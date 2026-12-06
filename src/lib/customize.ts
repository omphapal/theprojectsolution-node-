/**
 * Customize My Project: shared rules for the one-page form.
 *
 * File checks mirror the server (backend enquiry/UploadPolicy.java): extension, declared type and the file's first
 * bytes must agree. They exist for instant feedback; the server repeats every check and is the authority.
 * Limits match app.uploads.* (UPLOAD_MAX_FILES / UPLOAD_MAX_FILE_MB); keep them in step.
 */
export const MAX_FILES = Number(process.env.NEXT_PUBLIC_UPLOAD_MAX_FILES ?? 8);
export const MAX_FILE_MB = Number(process.env.NEXT_PUBLIC_UPLOAD_MAX_FILE_MB ?? 10);
export const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";

export type FileKind = "image" | "pdf";
const EXT: Record<string, FileKind> = { jpg: "image", jpeg: "image", png: "image", webp: "image", pdf: "pdf" };

/** The type the bytes really are (same signatures as the server), or null. */
export function sniff(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  if (b.length >= 5 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

const EXT_FOR: Record<string, string[]> = { "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"], "application/pdf": ["pdf"] };

/** null when the file is acceptable, otherwise a message the student can act on. */
export async function checkFile(file: File): Promise<{ kind: FileKind } | { error: string }> {
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  const kind = EXT[ext];
  if (!kind) return { error: `“${file.name}” is not a JPG, PNG, WebP image or a PDF.` };
  if (file.size === 0) return { error: `“${file.name}” is empty.` };
  if (file.size > MAX_FILE_MB * 1024 * 1024) return { error: `“${file.name}” is ${formatBytes(file.size)}; the limit is ${MAX_FILE_MB} MB per file.` };
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const actual = sniff(head);
  if (!actual || !EXT_FOR[actual].includes(ext)) return { error: `“${file.name}” is not really a .${ext} file (its content is different). Export it again and attach that.` };
  return { kind };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** Client-side mirror of RepoUrl.java for instant feedback (the server re-validates). */
export function githubRepoError(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^(git@|ssh:\/\/)/i.test(s)) return "Use the web address of the repository, like https://github.com/owner/repository.";
  let url: URL;
  try { url = new URL(s.includes("://") ? s : `https://${s}`); } catch { return "That is not a valid web address."; }
  if (!/^https?:$/.test(url.protocol)) return "Use an https://github.com/owner/repository address.";
  if (url.username || url.password || url.port || !/^(www\.)?github\.com$/i.test(url.hostname)) return "Only github.com repository addresses are supported.";
  const [owner, name] = url.pathname.replace(/^\/+/, "").split("/");
  if (!owner || !name) return "Include both the owner and the repository, like https://github.com/owner/repository.";
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(owner)) return "The owner part of the address is not a valid GitHub username.";
  const repo = name.replace(/\.git$/, "");
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(repo) || repo === "." || repo === "..") return "The repository part of the address is not valid.";
  return null;
}

/** Shapes returned by POST /github/inspect (GitHubInspector). */
export type RepoInspection = {
  status: "PUBLIC_RETRIEVED" | "NOT_FOUND_OR_PRIVATE" | "PRIVATE_REQUIRES_AUTHORIZATION" | "RATE_LIMITED" | "UNAVAILABLE" | "INVALID_URL";
  message: string;
  repository?: { fullName: string; url: string; description?: string | null; defaultBranch?: string; stars?: number; archived?: boolean; license?: string | null; topics?: string[]; pushedAt?: string | null };
  languages?: { name: string; percent: number }[];
  technologies?: string[];
  structure?: { topLevel: string[]; fileCount: number; folderCount: number; truncated: boolean };
  readme?: { excerpt: string; headings: string[] } | null;
  features?: string[];
  suggestions?: { area: string; text: string; basis: string }[];
  inspected?: string[];
  notes?: string[];
};

/** Sections of the server's requirement summary (RequirementSummary.java), in order. */
export const SUMMARY_SECTIONS: [string, string][] = [
  ["overview", "Project overview"], ["existingFunctionality", "Existing functionality"], ["requestedChanges", "Requested changes"],
  ["suggestedImprovements", "Suggested improvements"], ["technologyStack", "Recommended technology stack"], ["modules", "Required modules"],
  ["hardwareSoftware", "Hardware and software requirements"], ["technicalConsiderations", "Technical considerations"], ["deliverables", "Expected deliverables"],
];

export const BUDGETS = ["Under ₹3,000", "₹3,000–₹6,000", "₹6,000–₹10,000", "Above ₹10,000", "Not sure"];
export const DIFFICULTY = ["Basic", "Intermediate", "Advanced"];
export const ACADEMIC_LEVELS = ["Diploma", "BE / BTech", "BCA / BSc", "MCA / MSc", "ME / MTech", "Other"];
export const HARDWARE_STATUS = ["I have all components", "I have some components", "I need all components", "Not sure"];
export const TIMEFRAMES = ["Under 2 weeks", "2–4 weeks", "1–3 months", "More than 3 months"];
/** Must match CustomRequestController.DELIVERABLES. */
export const CUSTOM_DELIVERABLES = ["Source code", "Project report", "PPT presentation", "Circuit diagram", "Hardware kit", "Research paper", "Setup support", "Viva preparation", "Demo video"];
