import { db } from "../../database/pool";
import { parseObject, strip } from "../../utils/text";
import * as types from "./projectTypes";
import { slugify, titleKey } from "./text";

/**
 * Read side of the public catalogue (CatalogueStore). Returns teaser fields only: never features, deliverables or any
 * other detail behind the project-interest form (see services/leads.ts details()).
 *
 * The list is cached for 60 seconds per process. Admin changes invalidate this process's copy at once; other Node
 * processes (Hostinger may run more than one) pick the change up within the 60 seconds, as documented.
 */

export const DOMAIN_ORDER = ["iot", "embedded", "robotics", "ai-ml", "data-science", "android", "python", "web", "blockchain"];
const TTL_MS = 60_000;
const STOP = new Set(["with", "using", "based", "system", "project", "projects", "that", "this", "from", "into", "want", "need", "should", "would", "which",
  "have", "build", "create", "develop", "app", "and", "the", "for"]);

type Obj = Record<string, unknown>;

export type Teaser = {
  id: number; slug: string; title: string; abstractText: string | null; kind: "topic" | "detailed"; contentStatus: string; domain: string;
  secondaryDomains: string[]; themes: string[]; technologies: string[]; category: string | null; branch: string | null;
  featured: boolean; displayOrder: number; visual: Obj; card: Obj | null; hero: Obj | null;
};

export function toMap(t: Teaser): Obj {
  const m: Obj = { slug: t.slug, title: t.title };
  if (t.abstractText !== null) m.abstract = t.abstractText;
  Object.assign(m, { kind: t.kind, contentStatus: t.contentStatus, domain: t.domain, secondaryDomains: t.secondaryDomains, themes: t.themes, technologies: t.technologies });
  if (t.category !== null) m.category = t.category;
  if (t.branch !== null) m.branch = t.branch;
  m.featured = t.featured; m.visual = t.visual;
  if (t.card !== null) m.card = t.card;
  if (t.hero !== null) m.hero = t.hero;
  return m;
}

/** Before unlocking: enough to count and group projects, nothing that names one (no slug, title or abstract). */
export function lockedMap(t: Teaser): Obj {
  const m: Obj = { kind: t.kind, domain: t.domain, secondaryDomains: t.secondaryDomains, themes: t.themes, technologies: t.technologies };
  if (t.branch !== null) m.branch = t.branch;
  m.visual = t.visual;
  return m;
}

/** The public, indexable teaser of one project page: its title and a one-line summary. */
export function publicMap(t: Teaser): Obj {
  const m = toMap(t);
  const s = summary(t.abstractText);
  if (s === null) delete m.abstract; else m.abstract = s;
  return m;
}

const haystack = (t: Teaser) => `${t.title} ${t.abstractText ?? ""} ${t.technologies.join(" ")} ${t.themes.join(" ")}`.toLowerCase();
const inDomain = (t: Teaser, d: string) => d === t.domain || t.secondaryDomains.includes(d);

const KEY = Symbol.for("tps.backend.catalogue");
type G = typeof globalThis & { [KEY]?: { list: Teaser[]; at: number } | null };

export function invalidateCatalogue() { (globalThis as G)[KEY] = null; }

export async function all(): Promise<Teaser[]> {
  const g = globalThis as G;
  const c = g[KEY];
  if (c && Date.now() - c.at < TTL_MS) return c.list;
  const database = db();
  const secondary = new Map<number, string[]>(), themes = new Map<number, string[]>();
  for (const r of await database.query<{ project_id: number; kind: string; slug: string }>(
    `SELECT pt.project_id, t.kind, t.slug, pt.role FROM project_taxonomies pt JOIN taxonomies t ON t.id = pt.taxonomy_id
     WHERE (t.kind = 'DOMAIN' AND pt.role = 'SECONDARY') OR t.kind = 'THEME' ORDER BY t.display_order, t.slug`)) {
    const target = r.kind === "THEME" ? themes : secondary;
    const list = target.get(Number(r.project_id)) ?? [];
    list.push(String(r.slug));
    target.set(Number(r.project_id), list);
  }
  const media = new Map<number, Map<string, Obj>>();
  for (const r of await database.query<Obj>(
    "SELECT project_id, purpose, media_kind, asset_path, alt_text, source, licence, licence_url FROM project_media WHERE purpose IN ('CARD','HERO') ORDER BY display_order, id")) {
    const m: Obj = { kind: r.media_kind, path: r.asset_path, alt: r.alt_text, source: r.source, licence: r.licence };
    if (r.licence_url !== null && r.licence_url !== undefined) m.licenceUrl = r.licence_url;
    const id = Number(r.project_id);
    const byPurpose = media.get(id) ?? new Map<string, Obj>();
    if (!byPurpose.has(String(r.purpose))) byPurpose.set(String(r.purpose), m);
    media.set(id, byPurpose);
  }
  const out: Teaser[] = [];
  for (const r of await database.query<Obj>(
    `SELECT id, slug, title, abstract, catalogue_kind, content_status, primary_domain, category, branch, featured, display_order, details_json, thumbnail_url
     FROM projects WHERE published = TRUE AND status = 'PUBLISHED'`)) {
    const id = Number(r.id);
    const details = parseObject(r.details_json);
    const domain = r.primary_domain === null || r.primary_domain === undefined ? guessDomain(r.category as string | null) : String(r.primary_domain);
    let m = media.get(id) ?? new Map<string, Obj>();
    const thumb = r.thumbnail_url;
    if (thumb !== null && thumb !== undefined && String(thumb).trim() !== "") {
      // An image chosen in the admin's project editor replaces the illustration on the card and page.
      const alt = details.thumbnailAlt;
      const photo: Obj = { kind: "UPLOAD", path: String(thumb), alt: alt === null || alt === undefined || String(alt).trim() === "" ? String(r.title) : String(alt) };
      m = new Map(m); m.set("CARD", photo); m.set("HERO", photo);
    }
    out.push({
      id, slug: String(r.slug), title: String(r.title), abstractText: (r.abstract as string | null) ?? null,
      kind: r.catalogue_kind === "TOPIC" ? "topic" : "detailed", contentStatus: String(r.content_status), domain,
      secondaryDomains: secondary.get(id) ?? [], themes: themes.get(id) ?? [], technologies: strings(details.technologies),
      category: (r.category as string | null) ?? null, branch: (r.branch as string | null) ?? null, featured: r.featured === true || r.featured === 1,
      displayOrder: Number(r.display_order), visual: isObj(details.visual) ? details.visual : {}, card: m.get("CARD") ?? null, hero: m.get("HERO") ?? null,
    });
  }
  out.sort(defaultOrder);
  g[KEY] = { list: out, at: Date.now() };
  return out;
}

export const rank = (domain: string) => { const i = DOMAIN_ORDER.indexOf(domain); return i < 0 ? DOMAIN_ORDER.length : i; };

/** Java String.compareTo (UTF-16 code units), not localeCompare. */
export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function defaultOrder(a: Teaser, b: Teaser): number {
  return rank(a.domain) - rank(b.domain)
    || Number(a.kind !== "detailed") - Number(b.kind !== "detailed")
    || Number(!a.featured) - Number(!b.featured)
    || a.displayOrder - b.displayOrder
    || cmp(a.slug, b.slug);
}

export async function bySlug(slug: string): Promise<Teaser | null> {
  return (await all()).find((t) => t.slug === slug) ?? null;
}

/** Filter and search. With a query, relevance decides; IoT priority only breaks ties. */
export async function search(domain: string | null, theme: string | null, technology: string | null, kind: string | null, q: string | null): Promise<Teaser[]> {
  const query = q === null ? "" : q.trim().toLowerCase();
  const qKey = titleKey(query);
  const tokens = qKey.split(" ").filter((w) => w.length > 1);
  const hits: { t: Teaser; score: number }[] = [];
  for (const t of await all()) {
    if (domain && domain.trim() !== "" && !inDomain(t, domain)) continue;
    if (theme && theme.trim() !== "" && !t.themes.includes(theme)) continue;
    if (kind && kind.trim() !== "" && kind !== t.kind) continue;
    if (technology && technology.trim() !== "") {
      const tech = technology.toLowerCase();
      if (!t.technologies.some((x) => x.toLowerCase().includes(tech) || slugify(x) === tech) && !t.title.toLowerCase().includes(tech)) continue;
    }
    let score = 0;
    if (tokens.length > 0) {
      const tk = titleKey(t.title), hay = haystack(t);
      if (tk === qKey) score += 100;
      else if (tk.startsWith(qKey)) score += 60;
      const inTitle = tokens.filter((w) => tk.includes(w)).length;
      const inHay = tokens.filter((w) => hay.includes(w)).length;
      if (inHay < tokens.length) continue;
      score += inTitle * 10 + inHay * 4;
    }
    hits.push({ t, score });
  }
  return hits.sort((a, b) => b.score - a.score || defaultOrder(a.t, b.t)).map((h) => h.t);
}

export async function domainCounts(): Promise<Obj[]> {
  const list = await all();
  const primary = new Map<string, number>();
  for (const t of list) primary.set(t.domain, (primary.get(t.domain) ?? 0) + 1);
  const rows = await db().query<{ slug: string; name: string }>("SELECT slug, name FROM taxonomies WHERE kind = 'DOMAIN' AND active = TRUE ORDER BY display_order, name");
  return rows.map((r) => ({ slug: String(r.slug), name: r.name, count: primary.get(String(r.slug)) ?? 0,
    related: list.filter((t) => t.secondaryDomains.includes(String(r.slug))).length }));
}

export async function themeCounts(domain: string | null): Promise<Obj[]> {
  const scope = (await all()).filter((t) => !domain || domain.trim() === "" || inDomain(t, domain));
  const rows = await db().query<{ slug: string; name: string }>("SELECT slug, name FROM taxonomies WHERE kind = 'THEME' AND active = TRUE ORDER BY display_order, name");
  return rows.map((r) => ({ slug: String(r.slug), name: r.name, count: scope.filter((t) => t.themes.includes(String(r.slug))).length }));
}

export async function themeNames(): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const r of await db().query<{ slug: string; name: string }>("SELECT slug, name FROM taxonomies WHERE kind = 'THEME' AND active = TRUE ORDER BY display_order, name"))
    m.set(String(r.slug), String(r.name));
  return m;
}

export async function projectTypes(domain: string): Promise<types.ProjectType[]> {
  return types.forDomain(domain, await all(), await themeNames());
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rule-based recommendations over the real catalogue. Every point carries a human-readable reason. Locked callers get no names. */
export async function recommend(domain: string | null, projectType: string | null, technologies: string[], requirements: string | null,
  branch: string | null, limit: number, locked: boolean): Promise<Obj[]> {
  const typeLabel = types.label(domain, projectType, projectType !== null && projectType.startsWith("theme:") ? await themeNames() : new Map());
  const techPatterns = new Map<string, RegExp>();
  for (const tech of technologies) {
    const k = tech.toLowerCase().trim();
    if (k !== "" && !techPatterns.has(k)) techPatterns.set(k, new RegExp(`\\b${escapeRegex(k)}\\b`));
  }
  const words = new Set<string>();
  if (requirements !== null) for (const w of titleKey(requirements).split(" ")) if (w.length >= 4 && !STOP.has(w)) words.add(w);
  const HW = new Set(["iot", "embedded", "robotics"]);
  const hardwareDomain = domain !== null && HW.has(domain);
  const electronicsBranch = branch !== null && /(electronic|electrical|instrument|e&tc|entc|mechatronic)/.test(branch.toLowerCase());
  const scored: { t: Teaser; score: number; reasons: string[] }[] = [];
  for (const t of await all()) {
    let score = 0;
    const reasons: string[] = [];
    if (domain !== null && domain.trim() !== "") {
      if (domain === t.domain || (domain === "iot" && t.domain === "embedded")) { score += 40; reasons.push("In your chosen domain"); }
      else if (t.secondaryDomains.includes(domain)) { score += 22; reasons.push("Also relevant to your chosen domain"); }
      else if (hardwareDomain && HW.has(t.domain)) { score += 12; reasons.push("Related hardware project"); }
      else continue;
    }
    if (typeLabel !== null && types.matches(domain, projectType, t)) { score += 25; reasons.push(`Fits the project type you chose: ${typeLabel}`); }
    const hay = haystack(t);
    for (const tech of technologies) {
      const k = tech.toLowerCase().trim();
      if (k === "") continue;
      const hit = t.technologies.some((x) => x.toLowerCase().includes(k)) || techPatterns.get(k)!.test(hay);
      if (hit) { score += 15; reasons.push(`Uses ${tech}, which you selected`); }
    }
    let wordPoints = 0;
    const matched: string[] = [];
    for (const w of words) if (hay.includes(w) && wordPoints < 30) { wordPoints += 10; matched.push(w); }
    if (matched.length > 0) { score += wordPoints; reasons.push(`Matches your requirements: ${matched.join(", ")}`); }
    if (t.kind === "detailed") { score += 8; reasons.push("Full project details and deliverables available"); }
    if (electronicsBranch && hardwareDomain && HW.has(t.domain)) { score += 5; reasons.push("Suits an electronics/electrical branch"); }
    if (score > 0) scored.push({ t, score, reasons });
  }
  return scored
    .sort((a, b) => b.score - a.score || defaultOrder(a.t, b.t))
    .slice(0, Math.max(1, Math.min(limit, 12)))
    .map((s) => ({ ...(locked ? lockedMap(s.t) : toMap(s.t)), score: s.score, reasons: s.reasons }));
}

/** First sentence of an abstract, at most 180 characters, cut on a word boundary. */
export function summary(text: string | null): string | null {
  if (text === null || text.trim() === "") return null;
  let t = strip(text).replace(/\s+/g, " ");
  const end = t.indexOf(". ");
  if (end > 0) t = t.slice(0, end + 1);
  if (t.length <= 180) return t;
  const cut = t.lastIndexOf(" ", 177);
  return t.slice(0, cut > 80 ? cut : 177).replace(/[,;:\s]+$/, "") + "…";
}

/** Display name of a domain taxonomy (falls back to the slug). */
export async function domainName(slug: string): Promise<string> {
  const name = await db().scalar<string>("SELECT name FROM taxonomies WHERE kind = 'DOMAIN' AND slug = ? LIMIT 1", [slug]);
  return name ?? slug;
}

export const isDomain = (slug: string | null) => slug !== null && DOMAIN_ORDER.includes(slug);

function guessDomain(category: string | null): string {
  const c = (category ?? "").toLowerCase();
  if (c.includes("android")) return "android";
  if (c.includes("block")) return "blockchain";
  if (c.includes("iot") || c.includes("embedded")) return "iot";
  if (c.includes("ai") || c.includes("ml") || c.includes("machine")) return "ai-ml";
  if (c.includes("python")) return "python";
  return "web";
}

const isObj = (o: unknown): o is Obj => typeof o === "object" && o !== null && !Array.isArray(o);
const strings = (o: unknown): string[] => (Array.isArray(o) ? o.filter((x) => x !== null && x !== undefined).map((x) => (typeof x === "string" ? x : JSON.stringify(x))) : []);
