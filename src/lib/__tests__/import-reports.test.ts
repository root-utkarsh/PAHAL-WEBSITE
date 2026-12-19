import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDeterministicPhotoIds,
  computeEmptyAttachPatch,
  loadAttachMap,
  mapReportToEventInsert,
  parseCliArgs,
  REPORT_CLOUDINARY_FOLDER,
  resolveReportsFilePath,
  runImportReports,
  validateImportEnvironment,
  type ImportReportDatabase,
  type RawReportsFile,
} from "../../../scripts/import-reports";

const FIXTURE_IMAGES_DIR = path.resolve(process.cwd(), "data/report-import/images");
const REPORTS_JSON_PATH = path.resolve(process.cwd(), "data/report-import/reports.json");
const SUNDAY_VISITS_JSON_PATH = path.resolve(
  process.cwd(),
  "data/report-import/sunday-visits.json"
);

const TEST_ENV_CONFIG = {
  supabaseUrl: "https://chmggimipxyggjcypyti.supabase.co",
  supabaseProjectRef: "chmggimipxyggjcypyti",
  serviceRoleKey: "dummy-service-role-key",
  cloudName: "rbpzwx3k",
  apiKey: "dummy-api-key",
  apiSecret: "dummy-api-secret",
};

function makeMinimalReportsFixture(): RawReportsFile {
  return {
    academic_year: "2026-27",
    reports: [
      {
        number: 2,
        slug: "blood-donation-camp",
        title: "Blood Donation Camp",
        place: "Quantum University",
        community_focus: "Community Healthcare",
        focus_tag: "Community Healthcare",
        event_date: "2026-09-11",
        time_range: "10:00 AM - 04:20 PM",
        participants_count_label: "250",
        academic_year: "2026-27",
        summary: "Camp summary.",
        sections: {
          date_and_location: "Loc text",
          participants: "Part text",
          activities: "Act text",
          donor_screening_and_care: "Screen text",
          impact_and_achievements: "Impact text",
        },
        closing_line: "Closing text",
        photos: [
          {
            file: "image4.jpg",
            caption: "Camp photo 1",
            width: 1500,
            height: 844,
          },
          {
            file: "image5.jpg",
            caption: "Camp photo 2",
            width: 1430,
            height: 805,
          },
        ],
      },
    ],
  };
}

describe("scripts/import-reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps all 12 real reports to the exact required categories and preserves section order", () => {
    const raw = JSON.parse(fs.readFileSync(REPORTS_JSON_PATH, "utf8")) as RawReportsFile;
    expect(raw.reports).toHaveLength(12);

    const categoryByNumber = new Map<number, string>();
    for (const r of raw.reports) {
      const mapped = mapReportToEventInsert(r, raw.academic_year);
      categoryByNumber.set(r.number, mapped.category);
      expect(mapped.description).toBe(r.summary.trim());
      expect(mapped.report_sections.length).toBeGreaterThan(0);
    }

    expect(categoryByNumber.get(2)).toBe("blood_donation");
    expect(categoryByNumber.get(3)).toBe("awareness_event");
    expect(categoryByNumber.get(11)).toBe("awareness_event");
    for (const num of [1, 4, 5, 6, 7, 8, 9, 10, 12]) {
      expect(categoryByNumber.get(num)).toBe("mega_drive");
    }

    const mapped2 = mapReportToEventInsert(raw.reports[1], raw.academic_year);
    expect(mapped2.report_sections.map((s) => s.heading)).toEqual([
      "Date & Location",
      "Participants",
      "Activities",
      "Donor Screening & Care",
      "Impact & Achievements",
    ]);

    const mapped7 = mapReportToEventInsert(raw.reports[6], raw.academic_year);
    expect(mapped7.report_sections.map((s) => s.heading)).toEqual([
      "Date & Location",
      "Participants",
      "Activities",
      "Executive Leadership Council",
      "Impact & Achievements",
    ]);
  });

  it("enforces images Cloudinary account (rbpzwx3k) and deterministic folder public_ids", () => {
    expect(() =>
      validateImportEnvironment({
        NEXT_PUBLIC_SUPABASE_URL: "https://chmggimipxyggjcypyti.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "key",
        CLOUDINARY_CLOUD_NAME: "qlikxol5",
        CLOUDINARY_API_KEY: "k",
        CLOUDINARY_API_SECRET: "s",
      })
    ).toThrow(/qlikxol5/i);

    const validated = validateImportEnvironment({
      NEXT_PUBLIC_SUPABASE_URL: "https://chmggimipxyggjcypyti.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "key",
      CLOUDINARY_CLOUD_NAME: "rbpzwx3k",
      CLOUDINARY_API_KEY: "k",
      CLOUDINARY_API_SECRET: "s",
    });
    expect(validated.cloudName).toBe("rbpzwx3k");
    expect(validated.supabaseProjectRef).toBe("chmggimipxyggjcypyti");

    expect(buildDeterministicPhotoIds("blood-donation-camp", "image4.jpg")).toEqual({
      publicIdLeaf: "blood-donation-camp-image4",
      fullPublicId: `${REPORT_CLOUDINARY_FOLDER}/blood-donation-camp-image4`,
    });
  });

  it("prints project ref + cloud name and performs zero writes in --dry-run mode", async () => {
    const db: ImportReportDatabase = {
      findEventBySlug: vi.fn().mockResolvedValue(null),
      insertEvent: vi.fn(),
      listEventImages: vi.fn().mockResolvedValue([]),
      insertEventImage: vi.fn(),
      setCoverImageIfEmpty: vi.fn(),
    };
    const uploader = vi.fn();
    const logs: string[] = [];

    const summary = await runImportReports({
      options: parseCliArgs(["--dry-run"]),
      reportsFile: makeMinimalReportsFixture(),
      imagesDir: FIXTURE_IMAGES_DIR,
      envConfig: TEST_ENV_CONFIG,
      db,
      uploader,
      log: (line) => logs.push(line),
    });

    expect(summary).toEqual({
      dryRun: true,
      sourceFile: "reports.json",
      supabaseProjectRef: "chmggimipxyggjcypyti",
      cloudinaryCloudName: "rbpzwx3k",
      cloudinaryFolder: "pahal/reports",
      eventsToCreate: 1,
      eventsToAttach: 0,
      eventsExistingSkipped: 0,
      photosToUpload: 2,
      photosExistingSkipped: 0,
      coverImagesToSet: 1,
      differences: [],
      knownIssues: [],
    });
    expect(logs.join("\n")).toContain("Target Supabase project ref: chmggimipxyggjcypyti");
    expect(logs.join("\n")).toContain("Target Cloudinary cloud name: rbpzwx3k");
    expect(db.insertEvent).not.toHaveBeenCalled();
    expect(db.insertEventImage).not.toHaveBeenCalled();
    expect(db.setCoverImageIfEmpty).not.toHaveBeenCalled();
    expect(uploader).not.toHaveBeenCalled();
  });

  it("refuses a live run when --confirm-project is missing or mismatched", async () => {
    const db: ImportReportDatabase = {
      findEventBySlug: vi.fn(),
      insertEvent: vi.fn(),
      listEventImages: vi.fn(),
      insertEventImage: vi.fn(),
      setCoverImageIfEmpty: vi.fn(),
    };
    const uploader = vi.fn();

    await expect(
      runImportReports({
        options: parseCliArgs([]),
        reportsFile: makeMinimalReportsFixture(),
        imagesDir: FIXTURE_IMAGES_DIR,
        envConfig: TEST_ENV_CONFIG,
        db,
        uploader,
        log: vi.fn(),
      })
    ).rejects.toThrow(/--confirm-project=chmggimipxyggjcypyti/i);

    await expect(
      runImportReports({
        options: parseCliArgs(["--confirm-project=qsurwbarmobsjvzohacr"]),
        reportsFile: makeMinimalReportsFixture(),
        imagesDir: FIXTURE_IMAGES_DIR,
        envConfig: TEST_ENV_CONFIG,
        db,
        uploader,
        log: vi.fn(),
      })
    ).rejects.toThrow(/does not match target Supabase project ref/i);

    expect(db.findEventBySlug).not.toHaveBeenCalled();
    expect(uploader).not.toHaveBeenCalled();
  });

  it("is idempotent by slug and never overwrites existing event fields or attached photos", async () => {
    const db: ImportReportDatabase = {
      findEventBySlug: vi.fn().mockResolvedValue({
        id: "existing-evt-id",
        slug: "blood-donation-camp",
        title: "Edited Admin Title",
        image_url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/blood-donation-camp-image4.jpg",
      }),
      insertEvent: vi.fn(),
      listEventImages: vi.fn().mockResolvedValue([
        {
          id: "img-row-1",
          event_id: "existing-evt-id",
          url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/blood-donation-camp-image4.jpg",
          public_id: "pahal/reports/blood-donation-camp-image4",
          position: 0,
        },
      ]),
      insertEventImage: vi.fn().mockResolvedValue(undefined),
      setCoverImageIfEmpty: vi.fn(),
    };
    const uploader = vi.fn().mockResolvedValue({
      url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/blood-donation-camp-image5.jpg",
      public_id: "pahal/reports/blood-donation-camp-image5",
      width: 1430,
      height: 805,
    });

    const summary = await runImportReports({
      options: parseCliArgs(["--confirm-project=chmggimipxyggjcypyti"]),
      reportsFile: makeMinimalReportsFixture(),
      imagesDir: FIXTURE_IMAGES_DIR,
      envConfig: TEST_ENV_CONFIG,
      db,
      uploader,
      log: vi.fn(),
    });

    expect(summary).toEqual({
      dryRun: false,
      sourceFile: "reports.json",
      supabaseProjectRef: "chmggimipxyggjcypyti",
      cloudinaryCloudName: "rbpzwx3k",
      cloudinaryFolder: "pahal/reports",
      eventsToCreate: 0,
      eventsToAttach: 0,
      eventsExistingSkipped: 1,
      photosToUpload: 1,
      photosExistingSkipped: 1,
      coverImagesToSet: 0,
      differences: [],
      knownIssues: [],
    });
    expect(db.insertEvent).not.toHaveBeenCalled();
    expect(db.setCoverImageIfEmpty).not.toHaveBeenCalled();
    expect(uploader).toHaveBeenCalledTimes(1);
    expect(uploader).toHaveBeenCalledWith(
      expect.objectContaining({
        cloudName: "rbpzwx3k",
        folder: "pahal/reports",
        publicIdLeaf: "blood-donation-camp-image5",
      })
    );
    expect(db.insertEventImage).toHaveBeenCalledTimes(1);
    expect(db.insertEventImage).toHaveBeenCalledWith(
      expect.objectContaining({
        event_id: "existing-evt-id",
        public_id: "pahal/reports/blood-donation-camp-image5",
        position: 1,
      })
    );
  });

  it("parses --file argument, resolves default vs Sunday visits file, and maps sunday_visit category", async () => {
    expect(parseCliArgs(["--dry-run"])).toEqual({
      dryRun: true,
      confirmProject: null,
      file: "reports.json",
    });

    const svArgs = parseCliArgs(["--file=sunday-visits.json", "--dry-run"]);
    expect(svArgs).toEqual({
      dryRun: true,
      confirmProject: null,
      file: "sunday-visits.json",
    });
    expect(resolveReportsFilePath(svArgs.file)).toBe(SUNDAY_VISITS_JSON_PATH);
    expect(() => parseCliArgs(["--file="])).toThrow(/requires a non-empty file/i);
    expect(() => resolveReportsFilePath("bad.txt")).toThrow(/\.json file/i);

    const svFile = JSON.parse(
      fs.readFileSync(SUNDAY_VISITS_JSON_PATH, "utf8")
    ) as RawReportsFile;
    expect(svFile.reports).toHaveLength(5);

    const db: ImportReportDatabase = {
      findEventBySlug: vi.fn().mockResolvedValue(null),
      insertEvent: vi.fn(),
      listEventImages: vi.fn().mockResolvedValue([]),
      insertEventImage: vi.fn(),
      setCoverImageIfEmpty: vi.fn(),
    };
    const logs: string[] = [];

    const summary = await runImportReports({
      options: svArgs,
      reportsFile: svFile,
      imagesDir: FIXTURE_IMAGES_DIR,
      attachMap: loadAttachMap(path.resolve(process.cwd(), "data/report-import/attach-map.json")),
      envConfig: TEST_ENV_CONFIG,
      db,
      uploader: vi.fn(),
      log: (line) => logs.push(line),
    });

    expect(summary.eventsToCreate).toBe(5);
    expect(summary.photosToUpload).toBe(26);
    expect(summary.knownIssues.some((issue) => issue.includes("sv-2026-08-23-04.jpeg") && issue.includes("sv-2026-09-06-05.jpeg"))).toBe(true);
    expect(logs.join("\n")).toContain("Source file: sunday-visits.json");
    expect(logs.join("\n")).toContain("sv-2026-08-23-04.jpeg");
    for (const r of svFile.reports) {
      const mapped = mapReportToEventInsert(r, svFile.academic_year);
      expect(mapped.category).toBe("sunday_visit");
      expect(mapped.report_sections[0]?.heading).toBe("About the Visit");
    }
  });

  it("attaches mapped reports without overwriting existing fields, preserves title/date diffs, and is idempotent on re-run", async () => {
    const svFile = JSON.parse(
      fs.readFileSync(SUNDAY_VISITS_JSON_PATH, "utf8")
    ) as RawReportsFile;
    const singleReportFile: RawReportsFile = {
      academic_year: svFile.academic_year,
      reports: [svFile.reports[0]],
    };

    const existingEvent = {
      id: "evt-existing-sv",
      slug: null,
      title: "Sunday Visit: Community School",
      category: "sunday_visit",
      event_date: "2026-08-31",
      description: "Manually curated summary must remain intact.",
      image_url: null,
      place: null,
      time_range: null,
      participants_count_label: null,
      community_focus: null,
      focus_tag: null,
      academic_year: null,
      report_sections: null,
      closing_line: null,
    };

    const mapped = mapReportToEventInsert(svFile.reports[0], svFile.academic_year);
    const diffPlan = computeEmptyAttachPatch(existingEvent, mapped);
    expect(diffPlan.differences).toHaveLength(2);
    expect(diffPlan.preservedFields).toEqual(["description"]);
    expect(diffPlan.patch).not.toHaveProperty("description");
    expect(diffPlan.patch).not.toHaveProperty("title");
    expect(diffPlan.patch).not.toHaveProperty("event_date");
    expect(diffPlan.patch).toHaveProperty("place", "Jaysingha Village");
    expect(diffPlan.patch).toHaveProperty("slug", "sunday-visit-jaysingha-2026-08-23");
    expect(diffPlan.patch).toHaveProperty("report_sections");

    const fillEmptyReportFields = vi.fn().mockResolvedValue(undefined);
    const insertEvent = vi.fn();
    const insertEventImage = vi.fn().mockResolvedValue(undefined);
    const setCoverImageIfEmpty = vi.fn().mockResolvedValue(undefined);

    const db: ImportReportDatabase = {
      findEventBySlug: vi.fn().mockResolvedValue(null),
      findEventById: vi.fn().mockResolvedValue(existingEvent),
      insertEvent,
      fillEmptyReportFields,
      listEventImages: vi.fn().mockResolvedValue([
        {
          id: "existing-img-1",
          event_id: "evt-existing-sv",
          url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/old.jpg",
          public_id: "pahal/reports/old",
          position: 0,
        },
      ]),
      insertEventImage,
      setCoverImageIfEmpty,
    };
    let uploadedSeq = 0;
    const uploader = vi.fn().mockImplementation(async ({ publicIdLeaf }: { publicIdLeaf: string }) => {
      uploadedSeq += 1;
      return {
        url: `https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/${publicIdLeaf}.jpg`,
        public_id: `pahal/reports/${publicIdLeaf}`,
        width: 1000,
        height: 800 + uploadedSeq,
      };
    });

    const summary = await runImportReports({
      options: parseCliArgs(["--confirm-project=chmggimipxyggjcypyti", "--file=sunday-visits.json"]),
      reportsFile: singleReportFile,
      imagesDir: FIXTURE_IMAGES_DIR,
      attachMap: { "sunday-visit-jaysingha-2026-08-23": "evt-existing-sv" },
      envConfig: TEST_ENV_CONFIG,
      db,
      uploader,
      log: vi.fn(),
    });

    expect(summary.eventsToAttach).toBe(1);
    expect(summary.eventsToCreate).toBe(0);
    expect(summary.photosToUpload).toBe(4);
    expect(summary.differences).toHaveLength(2);
    expect(insertEvent).not.toHaveBeenCalled();
    expect(fillEmptyReportFields).toHaveBeenCalledWith(
      "evt-existing-sv",
      expect.not.objectContaining({
        title: expect.anything(),
        event_date: expect.anything(),
        category: expect.anything(),
        description: expect.anything(),
      })
    );
    expect(insertEventImage).toHaveBeenCalledWith(
      expect.objectContaining({ event_id: "evt-existing-sv", position: 1 })
    );
    expect(setCoverImageIfEmpty).toHaveBeenCalledWith(
      "evt-existing-sv",
      expect.stringContaining("sv-2026-08-23-01")
    );

    // Re-run attach once fields + photos are populated -> must be a clean no-op
    vi.clearAllMocks();
    const rerunDb: ImportReportDatabase = {
      findEventBySlug: vi.fn().mockResolvedValue(null),
      findEventById: vi.fn().mockResolvedValue({
        ...existingEvent,
        ...diffPlan.patch,
        image_url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/cover.jpg",
      }),
      insertEvent,
      fillEmptyReportFields,
      listEventImages: vi.fn().mockResolvedValue(
        (svFile.reports[0].photos ?? []).map((p, idx) => ({
          id: `img-${idx}`,
          event_id: "evt-existing-sv",
          url: `https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/${buildDeterministicPhotoIds(svFile.reports[0].slug, p.file).publicIdLeaf}.jpg`,
          public_id: buildDeterministicPhotoIds(svFile.reports[0].slug, p.file).fullPublicId,
          position: idx + 1,
        }))
      ),
      insertEventImage,
      setCoverImageIfEmpty,
    };

    const rerunSummary = await runImportReports({
      options: parseCliArgs(["--confirm-project=chmggimipxyggjcypyti", "--file=sunday-visits.json"]),
      reportsFile: singleReportFile,
      imagesDir: FIXTURE_IMAGES_DIR,
      attachMap: { "sunday-visit-jaysingha-2026-08-23": "evt-existing-sv" },
      envConfig: TEST_ENV_CONFIG,
      db: rerunDb,
      uploader,
      log: vi.fn(),
    });

    expect(rerunSummary.eventsToAttach).toBe(0);
    expect(rerunSummary.eventsExistingSkipped).toBe(1);
    expect(rerunSummary.photosToUpload).toBe(0);
    expect(rerunSummary.photosExistingSkipped).toBe(4);
    expect(fillEmptyReportFields).not.toHaveBeenCalled();
    expect(insertEventImage).not.toHaveBeenCalled();
    expect(setCoverImageIfEmpty).not.toHaveBeenCalled();
    expect(uploader).not.toHaveBeenCalled();
  });
});
