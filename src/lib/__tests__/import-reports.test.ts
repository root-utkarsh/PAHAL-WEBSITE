import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDeterministicPhotoIds,
  mapReportToEventInsert,
  parseCliArgs,
  REPORT_CLOUDINARY_FOLDER,
  runImportReports,
  validateImportEnvironment,
  type ImportReportDatabase,
  type RawReportsFile,
} from "../../../scripts/import-reports";

const FIXTURE_IMAGES_DIR = path.resolve(process.cwd(), "data/report-import/images");
const REPORTS_JSON_PATH = path.resolve(process.cwd(), "data/report-import/reports.json");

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
      supabaseProjectRef: "chmggimipxyggjcypyti",
      cloudinaryCloudName: "rbpzwx3k",
      cloudinaryFolder: "pahal/reports",
      eventsToCreate: 1,
      eventsExistingSkipped: 0,
      photosToUpload: 2,
      photosExistingSkipped: 0,
      coverImagesToSet: 1,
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
      supabaseProjectRef: "chmggimipxyggjcypyti",
      cloudinaryCloudName: "rbpzwx3k",
      cloudinaryFolder: "pahal/reports",
      eventsToCreate: 0,
      eventsExistingSkipped: 1,
      photosToUpload: 1,
      photosExistingSkipped: 1,
      coverImagesToSet: 0,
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
});
