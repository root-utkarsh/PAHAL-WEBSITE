import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

export type ReportPhotoInput = {
  file: string;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
};

export type RawReportInput = {
  number: number;
  slug: string;
  title: string;
  place?: string | null;
  community_focus?: string | null;
  focus_tag?: string | null;
  event_date: string;
  time_range?: string | null;
  participants_count_label?: string | null;
  academic_year?: string | null;
  summary: string;
  sections?: Record<string, string | null | undefined>;
  closing_line?: string | null;
  photos?: ReportPhotoInput[];
};

export type RawReportsFile = {
  academic_year: string;
  reports: RawReportInput[];
};

export type ReportSection = {
  heading: string;
  body: string;
};

export type ReportEventCategory =
  | "blood_donation"
  | "awareness_event"
  | "mega_drive";

export type MappedReportEvent = {
  title: string;
  category: ReportEventCategory;
  description: string;
  event_date: string;
  image_url: null;
  is_featured: boolean;
  accepting_volunteers: boolean;
  is_registration_open: boolean;
  slug: string;
  place: string | null;
  time_range: string | null;
  participants_count_label: string | null;
  community_focus: string | null;
  focus_tag: string | null;
  academic_year: string | null;
  report_sections: ReportSection[];
  closing_line: string | null;
};

export type ExistingEventRow = {
  id: string;
  slug: string | null;
  title: string;
  image_url: string | null;
};

export type ExistingEventImageRow = {
  id: string;
  event_id: string;
  url: string;
  public_id: string;
  position: number;
};

export type UploadedPhotoResult = {
  url: string;
  public_id: string;
  width: number | null;
  height: number | null;
};

export type ImportReportDatabase = {
  findEventBySlug(slug: string): Promise<ExistingEventRow | null>;
  insertEvent(event: MappedReportEvent): Promise<ExistingEventRow>;
  listEventImages(eventId: string): Promise<ExistingEventImageRow[]>;
  insertEventImage(row: {
    event_id: string;
    url: string;
    public_id: string;
    width: number | null;
    height: number | null;
    position: number;
    caption: string | null;
  }): Promise<void>;
  setCoverImageIfEmpty(eventId: string, imageUrl: string): Promise<void>;
};

export type ImportCloudinaryUploader = (params: {
  filePath: string;
  publicIdLeaf: string;
  folder: string;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}) => Promise<UploadedPhotoResult>;

export type ImportCliOptions = {
  dryRun: boolean;
  confirmProject: string | null;
};

export const REPORT_CLOUDINARY_FOLDER = "pahal/reports";
export const EXPECTED_IMAGES_CLOUD_NAME = "rbpzwx3k";
const FORBIDDEN_VIDEO_CLOUD_NAME = "qlikxol5";
const MAX_EVENT_GALLERY_PHOTOS = 12;

const SECTION_HEADINGS: Record<string, string> = {
  date_and_location: "Date & Location",
  participants: "Participants",
  activities: "Activities",
  community_engagement: "Community Engagement",
  donor_screening_and_care: "Donor Screening & Care",
  executive_leadership_council: "Executive Leadership Council",
  impact_and_achievements: "Impact & Achievements",
};

const REPORT_CATEGORY_BY_NUMBER: Record<number, ReportEventCategory> = {
  1: "mega_drive",
  2: "blood_donation",
  3: "awareness_event",
  4: "mega_drive",
  5: "mega_drive",
  6: "mega_drive",
  7: "mega_drive",
  8: "mega_drive",
  9: "mega_drive",
  10: "mega_drive",
  11: "awareness_event",
  12: "mega_drive",
};

function cleanNullableText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function formatSectionHeading(key: string): string {
  const mapped = SECTION_HEADINGS[key];
  if (mapped) return mapped;
  return key
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Converts a report's keyed sections object into an ordered array of `{ heading, body }`.
 */
export function mapReportSections(
  sections?: Record<string, string | null | undefined>
): ReportSection[] {
  if (!sections || typeof sections !== "object") return [];
  const ordered: ReportSection[] = [];
  for (const [key, rawBody] of Object.entries(sections)) {
    const body = cleanNullableText(rawBody);
    if (!body) continue;
    ordered.push({
      heading: formatSectionHeading(key),
      body,
    });
  }
  return ordered;
}

export function resolveReportCategory(report: Pick<RawReportInput, "number" | "slug">): ReportEventCategory {
  const category = REPORT_CATEGORY_BY_NUMBER[report.number];
  if (!category) {
    throw new Error(
      `Unsupported report number ${report.number} (${report.slug}). Explicit category mapping is required.`
    );
  }
  return category;
}

export function mapReportToEventInsert(
  report: RawReportInput,
  fallbackAcademicYear: string
): MappedReportEvent {
  return {
    title: report.title.trim(),
    category: resolveReportCategory(report),
    description: report.summary.trim(),
    event_date: report.event_date.trim(),
    image_url: null,
    is_featured: false,
    accepting_volunteers: false,
    is_registration_open: false,
    slug: report.slug.trim(),
    place: cleanNullableText(report.place),
    time_range: cleanNullableText(report.time_range),
    participants_count_label: cleanNullableText(report.participants_count_label),
    community_focus: cleanNullableText(report.community_focus),
    focus_tag: cleanNullableText(report.focus_tag),
    academic_year: cleanNullableText(report.academic_year) ?? cleanNullableText(fallbackAcademicYear),
    report_sections: mapReportSections(report.sections),
    closing_line: cleanNullableText(report.closing_line),
  };
}

/**
 * Builds a deterministic Cloudinary public_id leaf and full folder/id path from slug + file name.
 */
export function buildDeterministicPhotoIds(slug: string, fileName: string): {
  publicIdLeaf: string;
  fullPublicId: string;
} {
  const baseName = path.basename(fileName, path.extname(fileName));
  const safeSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const safeBase = baseName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const publicIdLeaf = `${safeSlug}-${safeBase}`;
  return {
    publicIdLeaf,
    fullPublicId: `${REPORT_CLOUDINARY_FOLDER}/${publicIdLeaf}`,
  };
}

export function extractSupabaseProjectRef(supabaseUrl: string): string {
  const parsed = new URL(supabaseUrl.trim());
  const firstLabel = parsed.hostname.split(".")[0];
  if (!firstLabel) {
    throw new Error(`Could not extract Supabase project ref from URL: ${supabaseUrl}`);
  }
  return firstLabel;
}

export function parseCliArgs(argv: string[]): ImportCliOptions {
  let dryRun = false;
  let confirmProject: string | null = null;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--confirm-project=")) {
      confirmProject = arg.slice("--confirm-project=".length).trim() || null;
    } else if (arg.trim()) {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return { dryRun, confirmProject };
}

export function validateImportEnvironment(env: Record<string, string | undefined>): {
  supabaseUrl: string;
  supabaseProjectRef: string;
  serviceRoleKey: string;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
} {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  const apiKey = env.CLOUDINARY_API_KEY?.trim() || "";
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim() || "";

  const missing: string[] = [];
  if (!supabaseUrl) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!serviceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!cloudName) missing.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missing.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missing.push("CLOUDINARY_API_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }

  if (cloudName === FORBIDDEN_VIDEO_CLOUD_NAME) {
    throw new Error(
      `Refusing to run against Ankuran video Cloudinary account (${FORBIDDEN_VIDEO_CLOUD_NAME}).`
    );
  }
  if (cloudName !== EXPECTED_IMAGES_CLOUD_NAME) {
    throw new Error(
      `Unexpected CLOUDINARY_CLOUD_NAME "${cloudName}". Expected "${EXPECTED_IMAGES_CLOUD_NAME}".`
    );
  }

  const supabaseProjectRef = extractSupabaseProjectRef(supabaseUrl);

  return {
    supabaseUrl,
    supabaseProjectRef,
    serviceRoleKey,
    cloudName,
    apiKey,
    apiSecret,
  };
}

function getMimeTypeForImage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

export async function uploadToCloudinary(params: {
  filePath: string;
  publicIdLeaf: string;
  folder: string;
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}): Promise<UploadedPhotoResult> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signParams: Record<string, string> = {
    allowed_formats: "jpg,png,webp",
    folder: params.folder,
    overwrite: "false",
    public_id: params.publicIdLeaf,
    timestamp,
    unique_filename: "false",
  };

  const paramString = Object.keys(signParams)
    .sort()
    .map((k) => `${k}=${signParams[k]}`)
    .join("&");

  const signature = crypto
    .createHash("sha1")
    .update(`${paramString}${params.apiSecret}`)
    .digest("hex");

  const fileBuffer = fs.readFileSync(params.filePath);
  const blob = new Blob([fileBuffer], { type: getMimeTypeForImage(params.filePath) });

  const form = new FormData();
  form.append("file", blob, path.basename(params.filePath));
  form.append("api_key", params.apiKey);
  form.append("timestamp", timestamp);
  form.append("signature", signature);
  form.append("folder", params.folder);
  form.append("public_id", params.publicIdLeaf);
  form.append("overwrite", "false");
  form.append("unique_filename", "false");
  form.append("allowed_formats", "jpg,png,webp");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${params.cloudName}/image/upload`,
    { method: "POST", body: form }
  );

  const json = (await response.json()) as {
    secure_url?: string;
    public_id?: string;
    width?: number;
    height?: number;
    error?: { message?: string };
  };

  if (!response.ok || !json.secure_url || !json.public_id) {
    throw new Error(
      `Cloudinary upload failed for ${path.basename(params.filePath)}: ${json.error?.message || response.statusText}`
    );
  }

  return {
    url: json.secure_url,
    public_id: json.public_id,
    width: typeof json.width === "number" ? json.width : null,
    height: typeof json.height === "number" ? json.height : null,
  };
}

export function createSupabaseImportDatabase(
  supabaseUrl: string,
  serviceRoleKey: string
): ImportReportDatabase {
  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  return {
    async findEventBySlug(slug: string): Promise<ExistingEventRow | null> {
      const { data, error } = await client
        .from("events")
        .select("id, slug, title, image_url")
        .eq("slug", slug)
        .maybeSingle();
      if (error) {
        throw new Error(`Failed looking up event slug "${slug}": ${error.message}`);
      }
      return (data as ExistingEventRow | null) ?? null;
    },

    async insertEvent(event: MappedReportEvent): Promise<ExistingEventRow> {
      const { data, error } = await client
        .from("events")
        .insert([event])
        .select("id, slug, title, image_url")
        .single();
      if (error || !data) {
        throw new Error(`Failed inserting event "${event.slug}": ${error?.message || "no data"}`);
      }
      return data as ExistingEventRow;
    },

    async listEventImages(eventId: string): Promise<ExistingEventImageRow[]> {
      const { data, error } = await client
        .from("event_images")
        .select("id, event_id, url, public_id, position")
        .eq("event_id", eventId)
        .order("position", { ascending: true });
      if (error) {
        throw new Error(`Failed listing event_images for ${eventId}: ${error.message}`);
      }
      return (data as ExistingEventImageRow[] | null) ?? [];
    },

    async insertEventImage(row): Promise<void> {
      const { error } = await client.from("event_images").insert([row]);
      if (error) {
        throw new Error(`Failed inserting event_image (${row.public_id}): ${error.message}`);
      }
    },

    async setCoverImageIfEmpty(eventId: string, imageUrl: string): Promise<void> {
      const { error } = await client
        .from("events")
        .update({ image_url: imageUrl })
        .eq("id", eventId)
        .is("image_url", null);
      if (error) {
        throw new Error(`Failed setting cover image_url for ${eventId}: ${error.message}`);
      }
    },
  };
}

export type ImportSummary = {
  dryRun: boolean;
  supabaseProjectRef: string;
  cloudinaryCloudName: string;
  cloudinaryFolder: string;
  eventsToCreate: number;
  eventsExistingSkipped: number;
  photosToUpload: number;
  photosExistingSkipped: number;
  coverImagesToSet: number;
};

export async function runImportReports(params: {
  options: ImportCliOptions;
  reportsFile: RawReportsFile;
  imagesDir: string;
  envConfig: ReturnType<typeof validateImportEnvironment>;
  db: ImportReportDatabase;
  uploader?: ImportCloudinaryUploader;
  log?: (line: string) => void;
}): Promise<ImportSummary> {
  const log = params.log ?? ((line: string) => console.log(line));
  const uploader = params.uploader ?? uploadToCloudinary;
  const { dryRun, confirmProject } = params.options;
  const { supabaseProjectRef, cloudName, apiKey, apiSecret } = params.envConfig;

  log(`Mode: ${dryRun ? "DRY RUN (no Cloudinary or database writes)" : "LIVE IMPORT"}`);
  log(`Target Supabase project ref: ${supabaseProjectRef}`);
  log(`Target Cloudinary cloud name: ${cloudName} (folder: ${REPORT_CLOUDINARY_FOLDER})`);

  if (!dryRun) {
    if (!confirmProject) {
      throw new Error(
        `Refusing live run without --confirm-project=${supabaseProjectRef}. Run with --dry-run first to inspect the plan.`
      );
    }
    if (confirmProject !== supabaseProjectRef) {
      throw new Error(
        `--confirm-project=${confirmProject} does not match target Supabase project ref ${supabaseProjectRef}. Aborting.`
      );
    }
  }

  let eventsToCreate = 0;
  let eventsExistingSkipped = 0;
  let photosToUpload = 0;
  let photosExistingSkipped = 0;
  let coverImagesToSet = 0;

  for (const report of params.reportsFile.reports) {
    const mapped = mapReportToEventInsert(report, params.reportsFile.academic_year);
    const photos = report.photos ?? [];

    for (const photo of photos) {
      const fullPath = path.join(params.imagesDir, photo.file);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Missing local photo file for ${mapped.slug}: ${fullPath}`);
      }
    }

    const existingEvent = await params.db.findEventBySlug(mapped.slug);
    const existingImages = existingEvent
      ? await params.db.listEventImages(existingEvent.id)
      : [];

    const existingPublicIds = new Set(existingImages.map((img) => img.public_id));
    let nextPosition =
      existingImages.length > 0
        ? Math.max(...existingImages.map((img) => img.position)) + 1
        : 0;

    if (existingEvent) {
      eventsExistingSkipped++;
      log(
        `[SKIP EVENT] #${report.number} ${mapped.slug} already exists (id=${existingEvent.id}; existing event fields preserved)`
      );
    } else {
      eventsToCreate++;
      log(
        `[${dryRun ? "WOULD CREATE EVENT" : "CREATE EVENT"}] #${report.number} (${mapped.category}) "${mapped.title}" [slug=${mapped.slug}] on ${mapped.event_date}`
      );
    }

    const pendingPhotos = photos.filter((photo) => {
      const { fullPublicId } = buildDeterministicPhotoIds(mapped.slug, photo.file);
      return !existingPublicIds.has(fullPublicId);
    });
    const skippedPhotosCount = photos.length - pendingPhotos.length;
    photosExistingSkipped += skippedPhotosCount;

    if (existingImages.length + pendingPhotos.length > MAX_EVENT_GALLERY_PHOTOS) {
      throw new Error(
        `Event ${mapped.slug} would exceed max ${MAX_EVENT_GALLERY_PHOTOS} gallery photos.`
      );
    }

    let createdEvent = existingEvent;
    if (!dryRun && !createdEvent) {
      createdEvent = await params.db.insertEvent(mapped);
      log(`  -> Inserted event id=${createdEvent.id}`);
    }

    let firstPhotoUrl = existingEvent?.image_url ?? null;

    for (const photo of photos) {
      const { publicIdLeaf, fullPublicId } = buildDeterministicPhotoIds(
        mapped.slug,
        photo.file
      );

      if (existingPublicIds.has(fullPublicId)) {
        log(`  [SKIP PHOTO] ${photo.file} (${fullPublicId} already attached)`);
        if (!firstPhotoUrl) {
          const matched = existingImages.find((img) => img.public_id === fullPublicId);
          if (matched) firstPhotoUrl = matched.url;
        }
        continue;
      }

      photosToUpload++;
      if (dryRun) {
        log(`  [WOULD UPLOAD PHOTO] ${photo.file} -> ${fullPublicId}`);
        continue;
      }

      if (!createdEvent) {
        throw new Error(`Internal error: missing createdEvent for ${mapped.slug}`);
      }

      const uploaded = await uploader({
        filePath: path.join(params.imagesDir, photo.file),
        publicIdLeaf,
        folder: REPORT_CLOUDINARY_FOLDER,
        cloudName,
        apiKey,
        apiSecret,
      });

      await params.db.insertEventImage({
        event_id: createdEvent.id,
        url: uploaded.url,
        public_id: uploaded.public_id,
        width: uploaded.width ?? photo.width ?? null,
        height: uploaded.height ?? photo.height ?? null,
        position: nextPosition++,
        caption: cleanNullableText(photo.caption),
      });

      log(`  -> Uploaded ${photo.file} as ${uploaded.public_id}`);
      if (!firstPhotoUrl) {
        firstPhotoUrl = uploaded.url;
      }
    }

    if (!existingEvent?.image_url && photos.length > 0) {
      coverImagesToSet++;
      if (dryRun) {
        log(`  [WOULD SET COVER] events.image_url -> first uploaded photo (${photos[0].file})`);
      } else if (createdEvent && firstPhotoUrl) {
        await params.db.setCoverImageIfEmpty(createdEvent.id, firstPhotoUrl);
        log(`  -> Set cover events.image_url for ${createdEvent.id}`);
      }
    }
  }

  log("");
  log("=== Summary ===");
  log(`Events to create: ${eventsToCreate}`);
  log(`Events already present (skipped/preserved): ${eventsExistingSkipped}`);
  log(`Photos to upload: ${photosToUpload}`);
  log(`Photos already attached (skipped/preserved): ${photosExistingSkipped}`);
  log(`Cover images to set (only where empty): ${coverImagesToSet}`);

  return {
    dryRun,
    supabaseProjectRef,
    cloudinaryCloudName: cloudName,
    cloudinaryFolder: REPORT_CLOUDINARY_FOLDER,
    eventsToCreate,
    eventsExistingSkipped,
    photosToUpload,
    photosExistingSkipped,
    coverImagesToSet,
  };
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const envConfig = validateImportEnvironment(process.env);
  const dataDir = path.resolve(process.cwd(), "data/report-import");
  const reportsPath = path.join(dataDir, "reports.json");
  const imagesDir = path.join(dataDir, "images");

  if (!fs.existsSync(reportsPath)) {
    throw new Error(`Reports file not found: ${reportsPath}`);
  }

  const reportsFile = JSON.parse(fs.readFileSync(reportsPath, "utf8")) as RawReportsFile;
  const db = createSupabaseImportDatabase(envConfig.supabaseUrl, envConfig.serviceRoleKey);

  await runImportReports({
    options,
    reportsFile,
    imagesDir,
    envConfig,
    db,
  });
}

const isEntrypoint =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error("Import error:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
