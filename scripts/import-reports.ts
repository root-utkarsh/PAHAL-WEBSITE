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
  category?: string | null;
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
  | "sunday_visit"
  | "mega_drive"
  | "blood_donation"
  | "ankuran"
  | "guest_lecture"
  | "awareness_event";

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

export type AttachableReportFields = {
  slug: string | null;
  description: string | null;
  place: string | null;
  time_range: string | null;
  participants_count_label: string | null;
  community_focus: string | null;
  focus_tag: string | null;
  academic_year: string | null;
  report_sections: ReportSection[] | null;
  closing_line: string | null;
};

export type ExistingEventRow = {
  id: string;
  slug: string | null;
  title: string;
  category?: string | null;
  event_date?: string | null;
  description?: string | null;
  image_url: string | null;
  place?: string | null;
  time_range?: string | null;
  participants_count_label?: string | null;
  community_focus?: string | null;
  focus_tag?: string | null;
  academic_year?: string | null;
  report_sections?: ReportSection[] | null;
  closing_line?: string | null;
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

export type AttachMap = Record<string, string>;

export type ImportReportDatabase = {
  findEventBySlug(slug: string): Promise<ExistingEventRow | null>;
  findEventById?(id: string): Promise<ExistingEventRow | null>;
  insertEvent(event: MappedReportEvent): Promise<ExistingEventRow>;
  fillEmptyReportFields?(
    eventId: string,
    patch: Partial<AttachableReportFields>
  ): Promise<void>;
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
  file: string;
};

export const REPORT_CLOUDINARY_FOLDER = "pahal/reports";
export const EXPECTED_IMAGES_CLOUD_NAME = "rbpzwx3k";
export const DEFAULT_REPORTS_FILE = "reports.json";
const FORBIDDEN_VIDEO_CLOUD_NAME = "qlikxol5";
const MAX_EVENT_GALLERY_PHOTOS = 12;

const ALLOWED_EVENT_CATEGORIES = new Set<ReportEventCategory>([
  "sunday_visit",
  "mega_drive",
  "blood_donation",
  "ankuran",
  "guest_lecture",
  "awareness_event",
]);

const SECTION_HEADINGS: Record<string, string> = {
  about_the_visit: "About the Visit",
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

const ATTACHABLE_STRING_FIELDS = [
  "slug",
  "description",
  "place",
  "time_range",
  "participants_count_label",
  "community_focus",
  "focus_tag",
  "academic_year",
  "closing_line",
] as const;

const EXISTING_EVENT_SELECT =
  "id, slug, title, category, event_date, description, image_url, place, time_range, participants_count_label, community_focus, focus_tag, academic_year, report_sections, closing_line";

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

export function resolveReportCategory(
  report: Pick<RawReportInput, "number" | "slug" | "category">
): ReportEventCategory {
  if (typeof report.category === "string" && report.category.trim() !== "") {
    const candidate = report.category.trim() as ReportEventCategory;
    if (!ALLOWED_EVENT_CATEGORIES.has(candidate)) {
      throw new Error(
        `Invalid event category "${candidate}" for report ${report.slug}.`
      );
    }
    return candidate;
  }

  const category = REPORT_CATEGORY_BY_NUMBER[report.number];
  if (!category) {
    throw new Error(
      `Unsupported report number ${report.number} (${report.slug}). Add "category" to the report entry or update category mapping.`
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
    academic_year:
      cleanNullableText(report.academic_year) ?? cleanNullableText(fallbackAcademicYear),
    report_sections: mapReportSections(report.sections),
    closing_line: cleanNullableText(report.closing_line),
  };
}

/**
 * Computes non-destructive report field updates for an attached event:
 * fills only NULL/blank fields on the existing event, never overwriting id,
 * title, event_date, category, or non-empty report values.
 */
export function computeEmptyAttachPatch(
  existing: ExistingEventRow,
  mapped: MappedReportEvent
): {
  patch: Partial<AttachableReportFields>;
  filledFields: string[];
  preservedFields: string[];
  differences: string[];
} {
  const patch: Partial<AttachableReportFields> = {};
  const filledFields: string[] = [];
  const preservedFields: string[] = [];
  const differences: string[] = [];

  const existingTitle = existing.title?.trim() || "";
  if (existingTitle !== mapped.title) {
    differences.push(
      `title differs: DB="${existingTitle}" vs report="${mapped.title}" (kept existing)`
    );
  }

  const existingDate = existing.event_date ? existing.event_date.slice(0, 10) : "";
  if (existingDate !== mapped.event_date) {
    differences.push(
      `event_date differs: DB="${existingDate}" vs report="${mapped.event_date}" (kept existing)`
    );
  }

  const existingCategory = existing.category?.trim() || "";
  if (existingCategory && existingCategory !== mapped.category) {
    differences.push(
      `category differs: DB="${existingCategory}" vs report="${mapped.category}" (kept existing)`
    );
  }

  for (const field of ATTACHABLE_STRING_FIELDS) {
    const incomingValue = mapped[field];
    if (!incomingValue) continue;
    const currentRaw = existing[field];
    const currentValue = typeof currentRaw === "string" ? currentRaw.trim() : "";
    if (!currentValue) {
      patch[field] = incomingValue;
      filledFields.push(field);
    } else {
      preservedFields.push(field);
    }
  }

  if (mapped.report_sections.length > 0) {
    const hasExistingSections =
      Array.isArray(existing.report_sections) && existing.report_sections.length > 0;
    if (!hasExistingSections) {
      patch.report_sections = mapped.report_sections;
      filledFields.push("report_sections");
    } else {
      preservedFields.push("report_sections");
    }
  }

  return { patch, filledFields, preservedFields, differences };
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
  let file = DEFAULT_REPORTS_FILE;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--confirm-project=")) {
      confirmProject = arg.slice("--confirm-project=".length).trim() || null;
    } else if (arg.startsWith("--file=")) {
      const value = arg.slice("--file=".length).trim();
      if (!value) {
        throw new Error("--file= requires a non-empty file name or path.");
      }
      file = value;
    } else if (arg.trim()) {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return { dryRun, confirmProject, file };
}

export function resolveReportsFilePath(
  fileArg: string,
  cwd = process.cwd()
): string {
  const trimmed = fileArg.trim();
  const dataDir = path.resolve(cwd, "data/report-import");
  const candidate =
    trimmed.includes("/") || trimmed.includes("\\")
      ? path.resolve(cwd, trimmed)
      : path.resolve(dataDir, trimmed);

  if (path.extname(candidate).toLowerCase() !== ".json") {
    throw new Error(`Reports file must be a .json file: ${trimmed}`);
  }
  return candidate;
}

export function loadAttachMap(attachMapPath: string): AttachMap {
  if (!fs.existsSync(attachMapPath)) {
    return {};
  }
  const raw = JSON.parse(fs.readFileSync(attachMapPath, "utf8")) as unknown;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`attach-map.json must be a JSON object mapping slug -> event_id.`);
  }

  const record = raw as Record<string, unknown>;
  const source =
    typeof record.attachments === "object" &&
    record.attachments !== null &&
    !Array.isArray(record.attachments)
      ? (record.attachments as Record<string, unknown>)
      : record;

  const out: AttachMap = {};
  for (const [slug, val] of Object.entries(source)) {
    if (slug.startsWith("_")) continue;
    if (typeof val !== "string" || !val.trim()) {
      throw new Error(
        `Invalid attach-map entry for "${slug}": expected non-empty event UUID string.`
      );
    }
    out[slug.trim()] = val.trim();
  }
  return out;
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
        .select(EXISTING_EVENT_SELECT)
        .eq("slug", slug)
        .maybeSingle();
      if (error) {
        throw new Error(`Failed looking up event slug "${slug}": ${error.message}`);
      }
      return (data as ExistingEventRow | null) ?? null;
    },

    async findEventById(id: string): Promise<ExistingEventRow | null> {
      const { data, error } = await client
        .from("events")
        .select(EXISTING_EVENT_SELECT)
        .eq("id", id)
        .maybeSingle();
      if (error) {
        throw new Error(`Failed looking up event id "${id}": ${error.message}`);
      }
      return (data as ExistingEventRow | null) ?? null;
    },

    async insertEvent(event: MappedReportEvent): Promise<ExistingEventRow> {
      const { data, error } = await client
        .from("events")
        .insert([event])
        .select(EXISTING_EVENT_SELECT)
        .single();
      if (error || !data) {
        throw new Error(
          `Failed inserting event "${event.slug}": ${error?.message || "no data"}`
        );
      }
      return data as ExistingEventRow;
    },

    async fillEmptyReportFields(
      eventId: string,
      patch: Partial<AttachableReportFields>
    ): Promise<void> {
      if (Object.keys(patch).length === 0) return;
      const { error } = await client.from("events").update(patch).eq("id", eventId);
      if (error) {
        throw new Error(
          `Failed filling empty report fields for event ${eventId}: ${error.message}`
        );
      }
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
        throw new Error(
          `Failed inserting event_image (${row.public_id}): ${error.message}`
        );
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
  sourceFile: string;
  supabaseProjectRef: string;
  cloudinaryCloudName: string;
  cloudinaryFolder: string;
  eventsToCreate: number;
  eventsToAttach: number;
  eventsExistingSkipped: number;
  photosToUpload: number;
  photosExistingSkipped: number;
  coverImagesToSet: number;
  differences: string[];
  knownIssues: string[];
};

export async function runImportReports(params: {
  options: ImportCliOptions;
  reportsFile: RawReportsFile;
  imagesDir: string;
  attachMap?: AttachMap;
  envConfig: ReturnType<typeof validateImportEnvironment>;
  db: ImportReportDatabase;
  uploader?: ImportCloudinaryUploader;
  log?: (line: string) => void;
}): Promise<ImportSummary> {
  const log = params.log ?? ((line: string) => console.log(line));
  const uploader = params.uploader ?? uploadToCloudinary;
  const attachMap = params.attachMap ?? {};
  const { dryRun, confirmProject, file } = params.options;
  const { supabaseProjectRef, cloudName, apiKey, apiSecret } = params.envConfig;

  log(`Mode: ${dryRun ? "DRY RUN (no Cloudinary or database writes)" : "LIVE IMPORT"}`);
  log(`Source file: ${file}`);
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

  // Verify every local photo exists and detect byte-identical duplicate photos
  const hashOccurrences = new Map<string, Array<{ slug: string; file: string }>>();
  for (const report of params.reportsFile.reports) {
    for (const photo of report.photos ?? []) {
      const fullPath = path.join(params.imagesDir, photo.file);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Missing local photo file for ${report.slug}: ${fullPath}`);
      }
      const digest = crypto
        .createHash("sha256")
        .update(fs.readFileSync(fullPath))
        .digest("hex");
      const list = hashOccurrences.get(digest) ?? [];
      list.push({ slug: report.slug, file: photo.file });
      hashOccurrences.set(digest, list);
    }
  }

  const knownIssues: string[] = [];
  for (const [digest, entries] of hashOccurrences.entries()) {
    if (entries.length > 1) {
      const formatted = entries.map((e) => `${e.file} (${e.slug})`).join(" and ");
      knownIssues.push(
        `Duplicate photo file content (sha256=${digest.slice(0, 12)}): ${formatted} are identical; both kept as requested.`
      );
    }
  }

  const missingTime = params.reportsFile.reports
    .filter((r) => !cleanNullableText(r.time_range))
    .map((r) => `#${r.number}`);
  if (missingTime.length > 0) {
    knownIssues.push(`Missing time_range on report(s): ${missingTime.join(", ")}.`);
  }

  const missingParticipants = params.reportsFile.reports
    .filter((r) => !cleanNullableText(r.participants_count_label))
    .map((r) => `#${r.number}`);
  if (missingParticipants.length > 0) {
    knownIssues.push(
      `Missing participants_count_label on report(s): ${missingParticipants.join(", ")}.`
    );
  }

  let eventsToCreate = 0;
  let eventsToAttach = 0;
  let eventsExistingSkipped = 0;
  let photosToUpload = 0;
  let photosExistingSkipped = 0;
  let coverImagesToSet = 0;
  const differences: string[] = [];

  for (const report of params.reportsFile.reports) {
    const mapped = mapReportToEventInsert(report, params.reportsFile.academic_year);
    const photos = report.photos ?? [];
    const mappedAttachId = attachMap[mapped.slug]?.trim() || null;

    let targetEvent: ExistingEventRow | null = null;
    let isAttachMode = false;

    if (mappedAttachId) {
      if (!params.db.findEventById) {
        throw new Error("Database adapter does not implement findEventById for attach-map.");
      }
      targetEvent = await params.db.findEventById(mappedAttachId);
      if (!targetEvent) {
        throw new Error(
          `Attach target event id="${mappedAttachId}" listed in attach-map.json for "${mapped.slug}" was not found.`
        );
      }
      isAttachMode = true;
    } else {
      targetEvent = await params.db.findEventBySlug(mapped.slug);
    }

    const existingImages = targetEvent
      ? await params.db.listEventImages(targetEvent.id)
      : [];

    const existingPublicIds = new Set(existingImages.map((img) => img.public_id));
    let nextPosition =
      existingImages.length > 0
        ? Math.max(...existingImages.map((img) => img.position)) + 1
        : 0;

    if (isAttachMode && targetEvent) {
      const attachPlan = computeEmptyAttachPatch(targetEvent, mapped);
      const hasFieldChanges = attachPlan.filledFields.length > 0;
      const pendingCount = photos.filter((photo) => {
        const { fullPublicId } = buildDeterministicPhotoIds(mapped.slug, photo.file);
        return !existingPublicIds.has(fullPublicId);
      }).length;
      const needsCover = !targetEvent.image_url && photos.length > 0;

      for (const diff of attachPlan.differences) {
        const line = `#${report.number} ${mapped.slug} -> ${targetEvent.id}: ${diff}`;
        differences.push(line);
      }

      if (!hasFieldChanges && pendingCount === 0 && !needsCover) {
        eventsExistingSkipped++;
        log(
          `[SKIP ATTACH] #${report.number} ${mapped.slug} -> existing event "${targetEvent.title}" (id=${targetEvent.id}; all mapped report fields and photos already present)`
        );
      } else {
        eventsToAttach++;
        log(
          `[${dryRun ? "WOULD ATTACH EVENT" : "ATTACH EVENT"}] #${report.number} ${mapped.slug} -> "${targetEvent.title}" (id=${targetEvent.id})`
        );
      }

      for (const diff of attachPlan.differences) {
        log(`  [DIFF] ${diff}`);
      }
      if (attachPlan.filledFields.length > 0) {
        log(
          `  [${dryRun ? "WOULD FILL EMPTY FIELDS" : "FILL EMPTY FIELDS"}] ${attachPlan.filledFields.join(", ")}`
        );
      }
      if (attachPlan.preservedFields.length > 0) {
        log(`  [PRESERVED NON-EMPTY FIELDS] ${attachPlan.preservedFields.join(", ")}`);
      }

      if (!dryRun && attachPlan.filledFields.length > 0) {
        if (!params.db.fillEmptyReportFields) {
          throw new Error(
            "Database adapter does not implement fillEmptyReportFields for attach-map."
          );
        }
        await params.db.fillEmptyReportFields(targetEvent.id, attachPlan.patch);
        log(`  -> Updated empty report fields on ${targetEvent.id}`);
      }
    } else if (targetEvent) {
      eventsExistingSkipped++;
      log(
        `[SKIP EVENT] #${report.number} ${mapped.slug} already exists (id=${targetEvent.id}; existing event fields preserved)`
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

    let resolvedEvent = targetEvent;
    if (!dryRun && !resolvedEvent) {
      resolvedEvent = await params.db.insertEvent(mapped);
      log(`  -> Inserted event id=${resolvedEvent.id}`);
    }

    let firstPhotoUrl = targetEvent?.image_url ?? null;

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

      if (!resolvedEvent) {
        throw new Error(`Internal error: missing resolvedEvent for ${mapped.slug}`);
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
        event_id: resolvedEvent.id,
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

    if (!targetEvent?.image_url && photos.length > 0) {
      coverImagesToSet++;
      if (dryRun) {
        log(`  [WOULD SET COVER] events.image_url -> first uploaded photo (${photos[0].file})`);
      } else if (resolvedEvent && firstPhotoUrl) {
        await params.db.setCoverImageIfEmpty(resolvedEvent.id, firstPhotoUrl);
        log(`  -> Set cover events.image_url for ${resolvedEvent.id}`);
      }
    }
  }

  log("");
  log("=== Differences (Preserved, Never Applied) ===");
  if (differences.length === 0) {
    log("None.");
  } else {
    for (const diff of differences) log(`- ${diff}`);
  }

  log("");
  log("=== Known Issues ===");
  if (knownIssues.length === 0) {
    log("None.");
  } else {
    for (const issue of knownIssues) log(`- ${issue}`);
  }

  log("");
  log("=== Summary ===");
  log(`Events to attach: ${eventsToAttach}`);
  log(`Events to create: ${eventsToCreate}`);
  log(`Events already present (skipped/preserved): ${eventsExistingSkipped}`);
  log(`Photos to upload: ${photosToUpload}`);
  log(`Photos already attached (skipped/preserved): ${photosExistingSkipped}`);
  log(`Cover images to set (only where empty): ${coverImagesToSet}`);

  return {
    dryRun,
    sourceFile: file,
    supabaseProjectRef,
    cloudinaryCloudName: cloudName,
    cloudinaryFolder: REPORT_CLOUDINARY_FOLDER,
    eventsToCreate,
    eventsToAttach,
    eventsExistingSkipped,
    photosToUpload,
    photosExistingSkipped,
    coverImagesToSet,
    differences,
    knownIssues,
  };
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const envConfig = validateImportEnvironment(process.env);
  const dataDir = path.resolve(process.cwd(), "data/report-import");
  const reportsPath = resolveReportsFilePath(options.file, process.cwd());
  const attachMapPath = path.join(dataDir, "attach-map.json");
  const imagesDir = path.join(dataDir, "images");

  if (!fs.existsSync(reportsPath)) {
    throw new Error(`Reports file not found: ${reportsPath}`);
  }

  const reportsFile = JSON.parse(fs.readFileSync(reportsPath, "utf8")) as RawReportsFile;
  const attachMap = loadAttachMap(attachMapPath);
  const db = createSupabaseImportDatabase(envConfig.supabaseUrl, envConfig.serviceRoleKey);

  await runImportReports({
    options: {
      ...options,
      file: path.relative(process.cwd(), reportsPath) || options.file,
    },
    reportsFile,
    imagesDir,
    attachMap,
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
