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
  name: "Utkarsh Raj",
  courseAndBatch: "B.Tech in Computer Science & Engineering, Batch of 2029",
  note: "I built this platform on my own, free of charge, so PAHAL can run events, track volunteers and issue verifiable certificates. I'm a second-year B.Tech CSE student who enjoys turning real problems into reliable software, and I also work on GenAI and LLM applications. Feedback or ideas? I'd love to hear them.",
  linkedinUrl: "[[LinkedIn URL]]",
  githubUrl: "https://github.com/root-utkarsh",
  email: "utkarshoffcialmail@gmail.com",
  photoPath: "/images/developer-utkarsh.png",
};

/**
 * Returns true once required developer identity fields contain no `[[` placeholders.
 * Optional link fields (such as linkedinUrl) may be empty or contain `[[` and are
 * omitted individually in the UI until populated.
 */
export function isDeveloperConfigReady(
  config: DeveloperConfig = DEVELOPER_CONFIG
): boolean {
  const requiredValues = [
    config.name,
    config.courseAndBatch,
    config.note,
    config.githubUrl,
    config.email,
    config.photoPath,
  ];

  return requiredValues.every(
    (val) => typeof val === "string" && val.trim().length > 0 && !val.includes("[[")
  );
}
