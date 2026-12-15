export interface DeveloperConfig {
  name: string;
  courseAndBatch: string;
  note: string;
  linkedinUrl: string;
  githubUrl: string;
  email: string;
  photoPath: string;
}

export const DEVELOPER_TECH_STACK = [
  "Next.js",
  "Supabase",
  "Tailwind CSS",
  "Vercel",
] as const;

export const DEVELOPER_CONFIG: DeveloperConfig = {
  name: "[[name]]",
  courseAndBatch: "[[course and batch]]",
  note: "[[two-line note]]",
  linkedinUrl: "[[LinkedIn URL]]",
  githubUrl: "[[GitHub URL]]",
  email: "[[professional email]]",
  photoPath: "[[photo path]]",
};

/**
 * Returns true only once all placeholders (`[[...]]`) in DEVELOPER_CONFIG
 * have been replaced with real values.
 */
export function isDeveloperConfigReady(
  config: DeveloperConfig = DEVELOPER_CONFIG
): boolean {
  const values = [
    config.name,
    config.courseAndBatch,
    config.note,
    config.linkedinUrl,
    config.githubUrl,
    config.email,
    config.photoPath,
  ];
  return values.every(
    (val) => typeof val === "string" && val.trim().length > 0 && !val.includes("[[")
  );
}
