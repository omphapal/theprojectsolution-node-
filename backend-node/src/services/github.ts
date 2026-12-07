import { config } from "../config/env";
import { cmp } from "./catalogue/store";
import { instant } from "../utils/text";

/**
 * GitHubInspector + RepoUrl + RepoAnalysis: reads public information about a GitHub repository through the GitHub REST
 * API, and nothing else.
 *  - Requests go only to GITHUB_API_BASE (https://api.github.com), built from a validated owner/name; redirects are not
 *    followed automatically, and one is honoured only when it stays on the same API base.
 *  - Only metadata, languages, the file list, the README and up to three manifest files are read, each with a size cap
 *    and a timeout. Code is never downloaded as an archive, built or executed. Private repositories are refused.
 *  - Results are cached per repository and process (15 minutes, failures 2 minutes).
 */

type Obj = Record<string, unknown>;

// ---------------------------------------------------------------------------------------------------- RepoUrl

export class InvalidRepoUrl extends Error {}
export type RepoUrl = { owner: string; name: string };
export const fullName = (r: RepoUrl) => `${r.owner}/${r.name}`;
export const htmlUrl = (r: RepoUrl) => `https://github.com/${r.owner}/${r.name}`;

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

export function parseRepoUrl(raw: string | null): RepoUrl {
  if (raw === null || raw.trim() === "") throw new InvalidRepoUrl("Enter your GitHub repository address.");
  let s = raw.trim();
  if (s.length > 300) throw new InvalidRepoUrl("That address is too long to be a GitHub repository.");
  if (s.startsWith("git@") || s.startsWith("ssh://")) throw new InvalidRepoUrl("Use the web address of the repository, like https://github.com/owner/repository.");
  if (!s.includes("://")) s = "https://" + s;
  // java.net.URI refuses these characters; WHATWG URL would silently encode them.
  if (/[\s<>"{}|\\^`]/.test(s)) throw new InvalidRepoUrl("That is not a valid web address.");
  let u: URL;
  try { u = new URL(s); } catch { throw new InvalidRepoUrl("That is not a valid web address."); }
  const scheme = u.protocol.replace(":", "").toLowerCase();
  if (scheme !== "https" && scheme !== "http") throw new InvalidRepoUrl("Use an https://github.com/owner/repository address.");
  const host = u.hostname.toLowerCase();
  if (u.username !== "" || u.password !== "" || u.port !== "" || /^[a-z]+:\/\/[^/]*:\d*(\/|$)/i.test(s) || !(host === "github.com" || host === "www.github.com"))
    throw new InvalidRepoUrl("Only github.com repository addresses are supported.");
  // WHATWG URL resolves "." and ".." segments ("/../../etc/passwd" → "/etc/passwd"); java.net.URI kept them, and the
  // owner check then refused the address. Read the path from the raw text so dot-segments are refused here too.
  const rawPath = s.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, "").replace(/[?#].*$/s, "");
  let path: string;
  try { path = decodeURIComponent(rawPath); } catch { throw new InvalidRepoUrl("That is not a valid web address."); }
  const parts = path.replace(/^\/+/, "").split("/");
  if (parts[0] === "." || parts[0] === "..") throw new InvalidRepoUrl("The owner part of the address is not a valid GitHub username.");
  if (parts.length < 2 || parts[0] === "" || parts[1] === "")
    throw new InvalidRepoUrl("Include both the owner and the repository, like https://github.com/owner/repository.");
  const owner = parts[0], name = parts[1].endsWith(".git") ? parts[1].slice(0, -4) : parts[1];
  if (!OWNER.test(owner)) throw new InvalidRepoUrl("The owner part of the address is not a valid GitHub username.");
  if (!NAME.test(name) || name === "." || name === "..") throw new InvalidRepoUrl("The repository part of the address is not valid.");
  return { owner, name };
}

// ---------------------------------------------------------------------------------------------------- RepoAnalysis

const DEPENDENCIES: [string, string][] = [
  ['"next"', "Next.js"], ['"react"', "React"], ['"vue"', "Vue"], ["@angular/core", "Angular"], ['"express"', "Express"],
  ['"mongoose"', "MongoDB (Mongoose)"], ['"mongodb"', "MongoDB"], ['"mysql', "MySQL"], ['"pg"', "PostgreSQL"], ['"firebase', "Firebase"],
  ['"socket.io', "Socket.IO"], ['"tailwindcss"', "Tailwind CSS"], ['"bootstrap"', "Bootstrap"], ['"jsonwebtoken"', "JWT authentication"],
  ['"passport', "Passport authentication"], ['"web3"', "Web3.js"], ['"ethers"', "ethers.js"], ['"hardhat"', "Hardhat"], ['"truffle"', "Truffle"],
  ['"jest"', "Jest (tests)"], ['"vitest"', "Vitest (tests)"], ['"typescript"', "TypeScript"],
  ["django", "Django"], ["flask", "Flask"], ["fastapi", "FastAPI"], ["tensorflow", "TensorFlow"], ["keras", "Keras"], ["torch", "PyTorch"],
  ["scikit-learn", "scikit-learn"], ["sklearn", "scikit-learn"], ["opencv", "OpenCV"], ["pandas", "pandas"], ["numpy", "NumPy"],
  ["matplotlib", "Matplotlib"], ["streamlit", "Streamlit"], ["nltk", "NLTK"], ["transformers", "Hugging Face Transformers"],
  ["pyserial", "PySerial"], ["rpi.gpio", "Raspberry Pi GPIO"], ["pytest", "pytest (tests)"],
  ["spring-boot-starter-web", "Spring Boot"], ["spring-boot-starter-security", "Spring Security"], ["spring-boot-starter-data-jpa", "Spring Data JPA"],
  ["mysql-connector", "MySQL"], ["postgresql", "PostgreSQL"], ["hibernate", "Hibernate"], ["junit", "JUnit (tests)"],
  ["com.android.application", "Android"], ["androidx", "AndroidX"], ["com.google.firebase", "Firebase"], ["retrofit", "Retrofit"], ["room-runtime", "Room database"],
  ["flutter:", "Flutter"], ["laravel/framework", "Laravel"],
  ["espressif32", "ESP32"], ["espressif8266", "ESP8266"], ["atmelavr", "Arduino (AVR)"], ["framework = arduino", "Arduino framework"],
];
const FILES: [RegExp, string][] = [
  [/(^|\/)[^/]+\.ino$/, "Arduino sketch"], [/(^|\/)platformio\.ini$/, "PlatformIO"], [/(^|\/)AndroidManifest\.xml$/, "Android"],
  [/(^|\/)pubspec\.yaml$/, "Flutter / Dart"], [/\.sol$/, "Solidity smart contracts"], [/(^|\/)Dockerfile$|(^|\/)(docker-)?compose\.ya?ml$/, "Docker"],
  [/^\.github\/workflows\//, "GitHub Actions CI"], [/\.ipynb$/, "Jupyter notebooks"], [/(^|\/)manage\.py$/, "Django"],
  [/(^|\/)firebase\.json$|(^|\/)google-services\.json$/, "Firebase"], [/\.(h5|keras|pt|pth|pkl|onnx|tflite)$/, "Trained model files"], [/\.php$/, "PHP"], [/\.sql$/, "SQL scripts"],
];
const MANIFESTS = new Set(["package.json", "requirements.txt", "pyproject.toml", "pipfile", "pom.xml", "build.gradle", "build.gradle.kts", "platformio.ini", "pubspec.yaml", "composer.json"]);

const baseName = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const depth = (p: string) => (p.match(/\//g) ?? []).length;
/** Java's \R. */
const LINES = /\r\n|[\n\x0B\f\r\u0085\u2028\u2029]/;

export function manifestPaths(paths: string[], max: number): string[] {
  return paths.filter((p) => MANIFESTS.has(baseName(p).toLowerCase()) && depth(p) <= 2 && !p.includes("node_modules/"))
    .sort((a, b) => (depth(a) !== depth(b) ? depth(a) - depth(b) : cmp(a, b))).slice(0, max);
}

const byValueDesc = (a: [string, number], b: [string, number]) => b[1] - a[1];

export function technologies(languages: Map<string, number>, paths: string[], manifests: Map<string, string>): string[] {
  const out = new Set<string>();
  const total = [...languages.values()].reduce((a, b) => a + b, 0);
  [...languages.entries()].sort(byValueDesc).filter(([, v]) => total === 0 || Math.floor((v * 100) / total) >= 2).slice(0, 6).forEach(([k]) => out.add(k));
  for (const content of manifests.values()) {
    const lower = content.toLowerCase();
    for (const [needle, label] of DEPENDENCIES) if (lower.includes(needle)) out.add(label);
  }
  for (const [re, label] of FILES) if (paths.some((p) => re.test(p))) out.add(label);
  return [...out].slice(0, 30);
}

export function languageShare(languages: Map<string, number>): Obj[] {
  const total = [...languages.values()].reduce((a, b) => a + b, 0);
  return [...languages.entries()].sort(byValueDesc).slice(0, 8)
    .map(([k, v]) => ({ name: cap(k, 40), percent: total === 0 ? 0 : Math.round((v * 1000) / total) / 10 }));
}

/** TreeSet(String.CASE_INSENSITIVE_ORDER): one entry per case-insensitive key (the first seen), sorted ignoring case. */
function caseInsensitiveSet(): { add(s: string): void; values(): string[] } {
  const m = new Map<string, string>();
  return {
    add(s) { const k = s.toLowerCase(); if (!m.has(k)) m.set(k, s); },
    values() { return [...m.entries()].sort((a, b) => cmp(a[0], b[0])).map(([, v]) => v); },
  };
}

export function structure(files: string[], dirs: string[], truncated: boolean): Obj {
  const top = caseInsensitiveSet(), topFiles = caseInsensitiveSet();
  for (const d of dirs) top.add(d.split("/")[0] + "/");
  for (const f of files) if (!f.includes("/")) topFiles.add(f); else top.add(f.split("/")[0] + "/");
  const entries = [...top.values(), ...topFiles.values()];
  return { topLevel: entries.slice(0, 40).map((s) => cap(s, 120)), fileCount: files.length, folderCount: dirs.length, truncated };
}

const HEADING = /^#{1,3}\s+(.+?)\s*#*\s*$/;
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/;

export function readmeFeatures(readme: string | null): string[] {
  if (readme === null) return [];
  const out: string[] = [];
  let inFeatures = false;
  for (const line of readme.split(LINES)) {
    const h = HEADING.exec(line);
    if (h) { inFeatures = /(feature|functionalit|what it does|capabilit|modules)/.test(h[1].toLowerCase()); continue; }
    if (!inFeatures) continue;
    const b = BULLET.exec(line);
    if (b) {
      const text = plain(b[1]);
      if (text.length >= 3) out.push(cap(text, 160));
      if (out.length >= 15) break;
    }
  }
  return out;
}

export function readmeHeadings(readme: string | null): string[] {
  if (readme === null) return [];
  const out: string[] = [];
  for (const line of readme.split(LINES)) { const h = HEADING.exec(line); if (h) out.push(cap(plain(h[1]), 80)); if (out.length >= 20) break; }
  return out;
}

export function readmeExcerpt(readme: string | null, max: number): string | null {
  if (readme === null) return null;
  const text = readme.replace(/```[\s\S]*?```/g, " ").replace(/<!--[\s\S]*?-->/g, " ");
  let sb = "";
  for (const line of text.split(LINES)) {
    const p = plain(line.replace(/^#+\s*/, "")).trim();
    if (p === "") continue;
    if (sb.length > 0) sb += "\n";
    sb += p;
    if (sb.length >= max) break;
  }
  return cap(sb, max);
}

export function suggestions(repo: Obj, techs: Set<string>, files: string[], dirs: string[], readme: string | null, truncated: boolean): Obj[] {
  const out: Obj[] = [];
  const add = (area: string, text: string, basis: string) => out.push({ area, text, basis });
  const lower = files.map((f) => f.toLowerCase());
  const hardware = [...techs].some((t) => t.startsWith("Arduino") || t === "PlatformIO" || t.startsWith("ESP") || t.includes("Raspberry"));
  const python = techs.has("Python") || lower.some((f) => f.endsWith(".py"));
  const node = lower.some((f) => f === "package.json" || f.endsWith("/package.json"));

  if (readme === null) add("documentation", "Add a README with the project overview, setup steps and screenshots.", "No README file was found.");
  else if (readme.trim().length < 400) add("documentation", "Expand the README: setup steps, how to run it, screenshots and the architecture.", `The README is very short (${readme.trim().length} characters).`);
  if (readme !== null && !/(!\[|<img)/.test(readme)) add("documentation", "Add screenshots or photos of the working project to the README (useful for the report and the viva).", "The README contains no images.");

  const tests = lower.some((f) => /^(.*\/)?(tests?|__tests__|spec)\/.*$/.test(f) || /^.*(_test|\.test|\.spec|test_)[^/]*\.(py|js|ts|tsx|java|kt|dart)$/.test(f) || /^.*\/src\/test\/.*$/.test(f));
  if (!tests && !hardware) add("quality", "Add automated tests for the main features.", "No test files or test folders were found.");
  if (!lower.some((f) => /^(?:(license|licence)(\.[a-z]+)?|copying)$/.test(f))) add("repository", "Add a LICENSE file so others know how the code may be used.", "No LICENSE file at the repository root.");
  if (!lower.includes(".gitignore")) add("repository", "Add a .gitignore so build output and local settings stay out of the repository.", "No .gitignore at the repository root.");

  const secrets = files.filter((f) => /^(.*\/)?(\.env(\.[a-z]+)?|credentials\.json|service-account[^/]*\.json|id_rsa|[^/]+\.pem|[^/]+\.p12|[^/]+\.keystore|[^/]+\.jks)$/i.test(f)
    && !/^.*\.env\.(example|sample|template)$/i.test(f)).slice(0, 5);
  if (secrets.length > 0) add("security", "Remove committed secret files from the repository and its history, then change those passwords and keys.", `Committed: ${secrets.join(", ")}.`);
  if (dirs.some((d) => d === "node_modules" || d.startsWith("node_modules/") || /^(venv|\.venv|env)(\/.*)?$/.test(d) || d === "__pycache__"))
    add("repository", "Remove dependency and cache folders (node_modules, venv, __pycache__) from git and list them in .gitignore.", "Dependency or cache folders are committed.");
  if (python && !lower.some((f) => f.endsWith("requirements.txt") || f.endsWith("pyproject.toml") || f.endsWith("pipfile")))
    add("setup", "Add requirements.txt (or pyproject.toml) with the exact library versions.", "Python code without a dependency list.");
  if (node && !lower.some((f) => f.endsWith("package-lock.json") || f.endsWith("yarn.lock") || f.endsWith("pnpm-lock.yaml")))
    add("setup", "Commit a lock file (package-lock.json) so the project installs the same way everywhere.", "package.json without a lock file.");
  if (hardware && !lower.some((f) => /^.*(circuit|schematic|wiring|connection)[^/]*\.(png|jpe?g|pdf|svg|fzz)$/.test(f) || f.endsWith(".fzz")))
    add("hardware", "Add a circuit diagram (Fritzing or an image) and a components list.", "Hardware project with no circuit diagram file.");
  if (!techs.has("GitHub Actions CI") && !hardware) add("quality", "Add a simple CI workflow that builds and tests every push.", "No .github/workflows folder.");
  if (repo.archived === true) add("maintenance", "The repository is archived (read-only); work would continue in a new copy.", "GitHub marks it as archived.");
  const pushed = repo.pushed_at;
  if (typeof pushed === "string") {
    const t = Date.parse(pushed);
    if (!Number.isNaN(t)) {
      const days = Math.floor((Date.now() - t) / 86_400_000);
      const hasDependencies = manifestPaths(files, 1).length > 0;
      if (days > 365) add("maintenance", hasDependencies
        ? "Update dependencies before extending it; the code has not changed for a long time."
        : "Check that it still builds with current tools before extending it; the code has not changed for a long time.", `Last push ${Math.floor(days / 30)} months ago.`);
    }
  }
  if (truncated) add("scope", "This is a large repository; only part of its file list could be read. Tell us which folders matter.", "GitHub returned a truncated file list.");
  return out;
}

/** Markdown/HTML inline syntax removed; untrusted text, rendered as plain text by the client. */
export function plain(s: string): string {
  return s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "")
    .replace(/[*_`~]{1,3}/g, "").replace(/[\x00-\x1F\x7F]/g, " ").replace(/[ \t\n\x0B\f\r]+/g, " ").trim();
}
export const cap = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max - 1) + "…");

// ---------------------------------------------------------------------------------------------------- inspector

const README_MAX = 300_000, MANIFEST_MAX = 200_000, JSON_MAX = 8_000_000, TREE_ENTRIES_MAX = 20_000;
const OK_TTL = 15 * 60_000, FAIL_TTL = 2 * 60_000, CACHE_MAX = 300;

type Reply = { status: number; body: string; headers: Headers };
class Failure extends Error { constructor(public status: string, message: string) { super(message); } }

const KEY = Symbol.for("tps.backend.github.cache");
type G = typeof globalThis & { [KEY]?: Map<string, { result: Obj; expires: number }> };
const cache = () => ((globalThis as G)[KEY] ??= new Map());
export const clearGithubCache = () => cache().clear();

function apiBase(): string {
  const base = new URL(config().github.apiBase);
  const loopback = base.hostname === "localhost" || base.hostname === "127.0.0.1";
  if (base.protocol !== "https:" && !(base.protocol === "http:" && loopback)) throw new Error("GITHUB_API_BASE must be an https URL");
  return config().github.apiBase.replace(/\/+$/, "");
}

async function readCapped(r: Response, maxBytes: number): Promise<string> {
  if (!r.body) return "";
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size <= maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => undefined);
  return Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8");
}

async function get(path: string, accept: string, maxBytes: number): Promise<Reply> {
  const base = apiBase();
  const { token, timeoutMs } = config().github;
  let url = base + path;
  for (let hop = 0; hop < 2; hop++) {
    const headers: Record<string, string> = { Accept: accept, "User-Agent": "project-solution-repo-inspector", "X-GitHub-Api-Version": "2022-11-28" };
    if (token !== "") headers.Authorization = `Bearer ${token}`;
    let r: Response;
    try {
      r = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      if ((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError") throw new Failure("UNAVAILABLE", "GitHub did not answer in time. Please try again.");
      throw new Failure("UNAVAILABLE", "GitHub could not be reached from our server. Please try again later.");
    }
    if (r.status === 301 || r.status === 302 || r.status === 307) {
      await r.body?.cancel().catch(() => undefined);
      const loc = r.headers.get("location") ?? "";
      if (!loc.startsWith(base + "/")) throw new Failure("NOT_FOUND_OR_PRIVATE", "The repository has moved to an address that cannot be inspected.");
      url = loc;
      continue;
    }
    let body: string;
    try { body = await readCapped(r, maxBytes); } catch { throw new Failure("UNAVAILABLE", "The answer from GitHub was interrupted. Please try again."); }
    return { status: r.status, body, headers: r.headers };
  }
  throw new Failure("UNAVAILABLE", "GitHub redirected too many times.");
}

function check(r: Reply, repoLevel: boolean) {
  const s = r.status;
  if (s >= 200 && s < 300) return;
  const limited = s === 429 || (s === 403 && r.headers.get("x-ratelimit-remaining") === "0");
  if (limited) {
    const reset = r.headers.get("x-ratelimit-reset");
    let when = "";
    if (reset !== null && /^-?\d+$/.test(reset)) when = ` Try again in about ${Math.max(1, Math.floor((Number(reset) - Math.floor(Date.now() / 1000) + 59) / 60))} minutes.`;
    throw new Failure("RATE_LIMITED", `GitHub's request limit for our server has been reached.${when} You can still submit the address; we will review it ourselves.`);
  }
  if (repoLevel && (s === 404 || s === 403 || s === 401))
    throw new Failure("NOT_FOUND_OR_PRIVATE", "This repository was not found. It may be private, deleted or misspelled. Private repositories cannot be read; you can still submit the address.");
  if (s === 451) throw new Failure("UNAVAILABLE", "GitHub has blocked access to this repository.");
  throw new Failure("UNAVAILABLE", `GitHub answered with an error (${s}). Please try again later.`);
}

const enc = (s: string) => encodeURIComponent(s);
const encPath = (p: string) => p.split("/").map(enc).join("/");
const str = (o: unknown, fallback: string | null, max: number) => (typeof o === "string" && o.trim() !== "" ? cap(plain(o), max) : fallback);
const jsonObj = (s: string): Obj => { const v = JSON.parse(s); if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object"); return v; };

function fail(out: Obj, status: string, message: string): Obj { out.status = status; out.message = message; out.inspected = []; return out; }
function partial(out: Obj, notes: string[], inspected: string[], f: Failure): Obj { out.status = f.status; out.message = f.message; out.inspected = inspected; out.notes = notes; return out; }

async function fetchRepo(repo: RepoUrl): Promise<Obj> {
  const out: Obj = { repository: { owner: repo.owner, name: repo.name, fullName: fullName(repo), url: htmlUrl(repo) }, inspectedAt: instant(new Date()) };
  const base = `/repos/${enc(repo.owner)}/${enc(repo.name)}`;
  let meta: Obj;
  try {
    const r = await get(base, "application/vnd.github+json", JSON_MAX);
    check(r, true);
    meta = jsonObj(r.body);
  } catch (e) {
    if (e instanceof Failure) return fail(out, e.status, e.message);
    return fail(out, "UNAVAILABLE", "GitHub's answer could not be read. Please try again later.");
  }
  if (meta.private === true) return fail(out, "PRIVATE_REQUIRES_AUTHORIZATION", "This repository is private. We only read public repositories; share access with us directly on WhatsApp if you want it reviewed.");

  const branch = typeof meta.default_branch === "string" && meta.default_branch.trim() !== "" ? meta.default_branch : "main";
  const repository: Obj = {
    owner: repo.owner, name: str(meta.name, repo.name, 100), fullName: str(meta.full_name, fullName(repo), 200), url: htmlUrl(repo),
    description: str(meta.description, null, 400), defaultBranch: cap(branch, 100),
    stars: typeof meta.stargazers_count === "number" ? Math.trunc(meta.stargazers_count) : 0, archived: meta.archived === true, fork: meta.fork === true,
    sizeKb: typeof meta.size === "number" ? Math.trunc(meta.size) : 0, pushedAt: str(meta.pushed_at, null, 40),
  };
  if (meta.license && typeof meta.license === "object" && !Array.isArray(meta.license)) repository.license = str((meta.license as Obj).spdx_id, null, 40);
  if (Array.isArray(meta.topics)) repository.topics = meta.topics.slice(0, 15).map((t) => cap(String(t), 40));
  out.repository = repository;

  const notes: string[] = [], inspected: string[] = ["Repository details"];
  const languages = new Map<string, number>();
  try {
    const r = await get(`${base}/languages`, "application/vnd.github+json", 200_000);
    check(r, false);
    for (const [k, v] of Object.entries(jsonObj(r.body))) if (typeof v === "number") languages.set(k, Math.trunc(v));
    inspected.push("Language breakdown");
  } catch (e) {
    notes.push("The language breakdown could not be read.");
    if (e instanceof Failure && e.status === "RATE_LIMITED") return partial(out, notes, inspected, e);
  }

  const files: string[] = [], dirs: string[] = [];
  let truncated = false;
  try {
    const r = await get(`${base}/git/trees/${enc(branch)}?recursive=1`, "application/vnd.github+json", JSON_MAX);
    check(r, false);
    const tree = jsonObj(r.body);
    truncated = tree.truncated === true;
    if (Array.isArray(tree.tree)) {
      for (const o of tree.tree) {
        if (files.length + dirs.length >= TREE_ENTRIES_MAX) { truncated = true; break; }
        if (!o || typeof o !== "object" || typeof (o as Obj).path !== "string" || ((o as Obj).path as string).length > 400) continue;
        const e = o as Obj;
        if (e.type === "tree") dirs.push(e.path as string); else if (e.type === "blob") files.push(e.path as string);
      }
    }
    inspected.push("File and folder list" + (truncated ? " (partial: very large repository)" : ""));
  } catch (e) {
    notes.push(files.length === 0 && e instanceof Failure && e.status === "UNAVAILABLE" && e.message.includes("(409)") ? "The repository is empty." : "The file list could not be read.");
    if (e instanceof Failure && e.status === "RATE_LIMITED") return partial(out, notes, inspected, e);
  }

  let readme: string | null = null;
  try {
    const r = await get(`${base}/readme`, "application/vnd.github.raw+json", README_MAX);
    if (r.status === 404) notes.push("The repository has no README.");
    else { check(r, false); readme = r.body; inspected.push("README"); }
  } catch { notes.push("The README could not be read."); }

  const manifests = new Map<string, string>();
  for (const path of manifestPaths(files, 3)) {
    try {
      const r = await get(`${base}/contents/${encPath(path)}?ref=${enc(branch)}`, "application/vnd.github.raw+json", MANIFEST_MAX);
      check(r, false);
      manifests.set(path, r.body);
      inspected.push(path);
    } catch { notes.push(`${path} could not be read.`); }
  }

  const techs = technologies(languages, files, manifests);
  out.status = "PUBLIC_RETRIEVED";
  out.message = notes.length === 0 ? "Public repository details retrieved." : "Public repository details retrieved, with some parts unavailable.";
  out.languages = languageShare(languages);
  out.technologies = techs;
  out.structure = structure(files, dirs, truncated);
  out.readme = readme === null ? null : { excerpt: readmeExcerpt(readme, 1500), headings: readmeHeadings(readme) };
  out.features = readmeFeatures(readme);
  out.suggestions = suggestions(meta, new Set(techs), files, dirs, readme, truncated);
  out.inspected = inspected;
  out.notes = notes;
  return out;
}

/** Inspection result for a validated repository address. Never throws for GitHub or network problems: the status says. */
export async function inspect(repo: RepoUrl): Promise<Obj> {
  const key = fullName(repo).toLowerCase();
  const c = cache().get(key);
  if (c && c.expires > Date.now()) return c.result;
  const result = await fetchRepo(repo);
  const ok = result.status === "PUBLIC_RETRIEVED";
  const m = cache();
  if (m.size >= CACHE_MAX) for (const [k, v] of m) if (v.expires < Date.now()) m.delete(k);
  if (m.size >= CACHE_MAX) m.clear();
  m.set(key, { result, expires: Date.now() + (ok ? OK_TTL : FAIL_TTL) });
  return result;
}
