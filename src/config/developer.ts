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
  note: "Second-year B.Tech CSE student at Quantum University focused on GenAI and LLM engineering. I build AI-powered applications using Python, LangChain, RAG pipelines, and vector databases—alongside local-first edge LLM tools (Qwen 2.5, Rust/Tauri) and production Next.js web platforms. Passionate about taking intelligent systems from prototype to reliable deployment.",
  linkedinUrl: "",
  githubUrl: "https://github.com/root-utkarsh",
  email: "utkarshoffcialmail@gmail.com",
  photoPath: "/images/developer-utkarsh.png",
};

/**
 * Returns true only once all placeholders (`[[...]]`) in DEVELOPER_CONFIG
 * have been removed and required identity fields are present.
 * Optional link fields (like linkedinUrl) may be left empty (`""`).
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
  const allValues = [...requiredValues, config.linkedinUrl];

  if (allValues.some((val) => typeof val !== "string" || val.includes("[["))) {
    return false;
  }

  return requiredValues.every((val) => val.trim().length > 0);
}
