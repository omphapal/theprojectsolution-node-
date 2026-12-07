import { readFileSync } from "node:fs";
import path from "node:path";
import { num as dbNum, tx, type Db, type Row } from "../../database/pool";
import { instant } from "../../utils/text";
import { slugify, titleKey } from "./text";

/**
 * CatalogueImporter + ImportReport: imports catalogue-dataset.json (built by scripts/build-catalogue-dataset.mjs).
 *
 *  - Transactional: the whole import commits or nothing does. A dry run executes the same statements and rolls back.
 *  - Idempotent: every source reference is unique, so re-running links nothing twice and creates no duplicate project.
 *  - Non-destructive: existing projects are matched by source reference, slug or exact title key and are never
 *    overwritten; only missing catalogue fields, source references, taxonomy links and media are added.
 *  - Strict: an invalid record aborts the import and is reported; nothing is skipped silently.
 *
 * The dataset file is CATALOGUE_DATASET, default backend-node/data/catalogue-dataset.json (a copy of the file the Java
 * build shipped in its classpath).
 */

type O = Record<string, unknown>;
const CONTENT_STATUSES = new Set(["TOPIC_ONLY", "NEEDS_DESCRIPTION", "NEEDS_TECHNICAL_REVIEW", "READY_FOR_PUBLICATION", "PUBLISHED"]);
const PHOTOS: Record<string, [string, string, string, string, number, number]> = {
  "raspberry-pi-lights": ["Raspberry Pi 4 single-board computer lit in pink and purple light", "ReadyPlayerEmma / Wikimedia Commons", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0/", 1600, 1199],
  "arduino-uno": ["Close-up of a blue Arduino Uno microcontroller board", "JrawX / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", 1600, 1203],
  "esp32-devboard": ["ESP32 Wi-Fi development board on a white background", "Ubahnverleih / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", 1600, 1251],
  nodemcu: ["NodeMCU ESP8266 development board resting on a datasheet", "Vowstar / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", 1600, 1067],
  "line-follower": ["Small line-following robot on a black-line competition track", "Celesta IITPatna / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", 1600, 1067],
  "robot-arm": ["Student-built robotic hand with servo motors wired to a breadboard", "Луната1999 / Wikimedia Commons", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", 1600, 1200],
  "drone-flight": ["White camera drone hovering against a pale sky", "Josh Sorenson / Wikimedia Commons", "CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/", 1600, 1067],
};

const list = (o: unknown): O[] => (Array.isArray(o) ? (o as O[]) : []);
const map = (o: unknown): O => (o !== null && typeof o === "object" && !Array.isArray(o) ? (o as O) : {});
const str = (o: unknown): string | null => (o === null || o === undefined ? null : String(o));
/** Number.intValue(): numbers only, truncated; anything else 0. */
const num = (o: unknown): number => (typeof o === "number" ? Math.trunc(o) | 0 : 0);
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

export function datasetPath(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.CATALOGUE_DATASET?.trim() || path.join(/*turbopackIgnore: true*/ process.cwd(), "backend-node", "data", "catalogue-dataset.json"));
}

export class ImportReport {
  readonly ranAt = instant(new Date());
  outcome = "NOT RUN";
  failed = false;
  batchId: number | null = null;
  expectedRecords = 0; expectedSourceReferences = 0; sourceRecords = 0; sourceReferences = 0;
  inserted = 0; updated = 0; unchanged = 0; needsMoreInformation = 0; taxonomiesCreated = 0; existingTitleKeysFilled = 0;
  dbSourceReferences = 0; dbProjectsLinked = 0;
  dbTotals: Row[] = [];
  readonly invalid: string[] = []; readonly uncategorized: string[] = []; readonly mergedExactDuplicates: string[] = [];
  readonly exactDuplicatesOfExisting: string[] = []; readonly nearDuplicates: string[] = []; readonly slugCollisions: string[] = [];
  readonly updatedTitles: string[] = [];

  constructor(readonly dryRun: boolean, readonly checksum: string) {}

  verified(): boolean {
    return !this.failed && this.invalid.length === 0 && this.dbSourceReferences === this.sourceReferences && this.dbProjectsLinked >= this.sourceRecords;
  }

  summary(): O {
    return {
      dryRun: this.dryRun, outcome: this.outcome, checksum: this.checksum, batchId: this.batchId, ranAt: this.ranAt,
      datasetRecords: this.sourceRecords, datasetSourceReferences: this.sourceReferences,
      inserted: this.inserted, updatedExisting: this.updated, unchanged: this.unchanged,
      topicOnlyNeedingInformation: this.needsMoreInformation, taxonomiesCreated: this.taxonomiesCreated,
      mergedExactDuplicates: this.mergedExactDuplicates.length, exactDuplicatesOfExistingRecords: this.exactDuplicatesOfExisting.length,
      nearDuplicatesForReview: this.nearDuplicates.length, invalid: this.invalid.length, uncategorized: this.uncategorized.length,
      dbSourceReferencesPresent: this.dbSourceReferences, dbProjectsLinkedToSources: this.dbProjectsLinked, verified: this.verified(),
    };
  }

  toMap(): O {
    return {
      ...this.summary(), invalidRecords: this.invalid, uncategorizedRecords: this.uncategorized, mergedExactDuplicateTitles: this.mergedExactDuplicates,
      exactDuplicatesOfExistingTitles: this.exactDuplicatesOfExisting, nearDuplicatePairs: this.nearDuplicates,
      slugCollisions: this.slugCollisions, updatedRecords: this.updatedTitles, dbTotals: this.dbTotals,
    };
  }

  toMarkdown(databaseLabel: string): string {
    let b = "# Project import report\n\n";
    b += `Generated by \`CatalogueImporter\` on ${this.ranAt} against ${databaseLabel}.\n\n`;
    b += `- Mode: **${this.dryRun ? "dry run (rolled back)" : "apply"}**\n`;
    b += `- Outcome: **${this.outcome}**\n`;
    b += `- Dataset checksum: \`${this.checksum}\`${this.batchId === null ? "" : ` · import batch #${this.batchId}`}\n`;
    b += `- Counts verified against the database: **${this.verified() ? "yes" : "NO"}**\n\n`;
    b += "## Totals\n\n| Measure | Count |\n|---|---:|\n";
    const row = (label: string, n: number) => { b += `| ${label} | ${n} |\n`; };
    row("Source entries in the PDFs and live site (source references)", this.sourceReferences);
    row("Unique catalogue records after exact-duplicate merging", this.sourceRecords);
    row("New projects inserted", this.inserted);
    row("Existing records updated (source links or missing catalogue fields added)", this.updated);
    row("Existing records already complete (unchanged)", this.unchanged);
    row("Exact duplicates merged (records with more than one source occurrence)", this.mergedExactDuplicates.length);
    row("Exact duplicates of records already in the database", this.exactDuplicatesOfExisting.length);
    row("Potential (near) duplicates queued for manual review", this.nearDuplicates.length);
    row("Invalid entries", this.invalid.length);
    row("Uncategorized entries", this.uncategorized.length);
    row("Inserted records needing more information (Topic Only)", this.needsMoreInformation);
    row("Source references present in the database after the run", this.dbSourceReferences);
    row("Projects linked to those source references", this.dbProjectsLinked);
    b += "\n## Database totals by domain\n\n| Domain | Kind | Content status | Projects |\n|---|---|---|---:|\n";
    for (const r of this.dbTotals) b += `| ${String(r.domain)} | ${String(r.kind)} | ${String(r.contentStatus)} | ${String(r.n)} |\n`;
    const section = (title: string, items: string[]) => {
      b += `\n## ${title} (${items.length})\n\n`;
      if (items.length === 0) b += "None.\n";
      for (const i of items) b += `- ${i.replace(/\|/g, "\\|")}\n`;
    };
    section("Invalid entries", this.invalid);
    section("Uncategorized entries", this.uncategorized);
    section("Exact duplicates merged (all source references kept)", this.mergedExactDuplicates);
    section("Exact duplicates of records already in the database", this.exactDuplicatesOfExisting);
    section("Potential duplicates — kept separate until an admin reviews them (Admin → Catalogue)", this.nearDuplicates);
    section("Slug collisions resolved", this.slugCollisions);
    section("Existing records updated", this.updatedTitles);
    return b;
  }
}

function load(file = datasetPath()): O {
  try {
    return map(JSON.parse(readFileSync(file, "utf8")));
  } catch (e) {
    throw new Error(`Catalogue dataset ${file} is missing or unreadable (${(e as Error).message})`);
  }
}

function validate(dataset: O, projects: O[], report: ImportReport) {
  const domains = new Set(list(dataset.domains).map((d) => String(d.slug)));
  const slugs = new Set<string>(), refs = new Set<string | null>();
  for (const p of projects) {
    const slug = str(p.slug), title = str(p.title), domain = str(p.domain);
    const problems: string[] = [];
    if (slug === null || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) problems.push("invalid slug");
    else if (slugs.has(slug)) problems.push("slug repeated in dataset");
    else slugs.add(slug);
    if (title === null || title.trim() === "" || title.length > 220) problems.push("missing or over-long title");
    if (domain === null || !domains.has(domain)) problems.push(`unknown domain '${String(domain)}'`);
    if (!CONTENT_STATUSES.has(str(p.contentStatus) ?? "")) problems.push("invalid content status");
    const sources = list(p.sources);
    if (sources.length === 0) problems.push("no source reference");
    for (const s of sources) { const ref = str(s.ref); if (refs.has(ref)) problems.push(`source reference ${String(s.ref ?? null)} repeated`); else refs.add(ref); }
    if (domain !== null && !domains.has(domain)) report.uncategorized.push(String(title));
    if (problems.length > 0) report.invalid.push(`${String(title)} (${String(slug)}): ${problems.join(", ")}`);
  }
  if (report.expectedRecords !== projects.length) report.invalid.push(`dataset says ${report.expectedRecords} records but contains ${projects.length}`);
  if (report.expectedSourceReferences !== report.sourceReferences)
    report.invalid.push(`dataset says ${report.expectedSourceReferences} source references but contains ${report.sourceReferences}`);
}

function domainCategory(domain: string | null, detailed: boolean): string {
  switch (domain) {
    case "iot": return detailed ? "IoT" : "IoT & Embedded Systems";
    case "embedded": return "Embedded & Electronics";
    case "robotics": return "Robotics";
    case "ai-ml": return detailed ? "AI / ML" : "AI & Machine Learning";
    case "data-science": return "Data Science";
    case "android": return "Android";
    case "python": return "Python";
    case "web": return "Web Development";
    case "blockchain": return "Blockchain";
    default: return "Engineering";
  }
}

async function apply(d: Db, dataset: O, projects: O[], report: ImportReport) {
  let batchId: number | null = null;
  if (!report.dryRun) {
    const res = await d.update("INSERT INTO import_batches (batch_key, dataset_checksum, mode, status) VALUES (?, ?, 'APPLY', 'RUNNING')",
      [`catalogue-${report.checksum}-${Date.now()}`, report.checksum]);
    batchId = res.insertId;
    report.batchId = batchId;
  }

  // Taxonomies: never rename an existing (possibly admin-edited) term.
  for (const t of list(dataset.domains)) report.taxonomiesCreated += (await d.update(
    "INSERT IGNORE INTO taxonomies (kind, slug, name, display_order) VALUES ('DOMAIN', ?, ?, ?)", [t.slug ?? null, t.name ?? null, num(t.order)])).affectedRows;
  for (const t of list(dataset.themes)) report.taxonomiesCreated += (await d.update(
    "INSERT IGNORE INTO taxonomies (kind, slug, name, display_order) VALUES ('THEME', ?, ?, ?)", [t.slug ?? null, t.name ?? null, num(t.order)])).affectedRows;
  const techNames = new Map<string, string>();
  for (const p of projects) for (const t of (Array.isArray(p.technologies) ? p.technologies : []) as unknown[]) {
    const name = String(t).trim(), slug = slugify(name);
    if (slug !== "" && name.length <= 180 && !techNames.has(slug)) techNames.set(slug, name);
  }
  for (const [slug, name] of techNames) report.taxonomiesCreated += (await d.update(
    "INSERT IGNORE INTO taxonomies (kind, slug, name) VALUES ('TECHNOLOGY', ?, ?)", [slug, name])).affectedRows;
  const taxonomyIds = new Map<string, number>();
  for (const r of await d.query("SELECT id, kind, slug FROM taxonomies WHERE kind IN ('DOMAIN','THEME','TECHNOLOGY')"))
    taxonomyIds.set(`${String(r.kind)}:${String(r.slug)}`, Number(r.id));

  // Existing rows without a title key (admin-created before V3) get one, so exact duplicates are found.
  for (const r of await d.query("SELECT id, title FROM projects WHERE title_key IS NULL"))
    report.existingTitleKeysFilled += (await d.update("UPDATE projects SET title_key = ? WHERE id = ?", [titleKey(str(r.title)), r.id])).affectedRows;

  const link = async (projectId: number, taxonomyId: number | undefined, role: string) => {
    if (taxonomyId !== undefined) await d.update("INSERT IGNORE INTO project_taxonomies (project_id, taxonomy_id, role) VALUES (?, ?, ?)", [projectId, taxonomyId, role]);
  };
  const linkSources = async (projectId: number, sources: O[]) => {
    let n = 0;
    for (const s of sources) n += (await d.update(`INSERT IGNORE INTO project_sources (project_id, source_ref, source_file, source_page, source_section, original_number, original_title, source_url, import_batch_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [projectId, s.ref ?? null, s.file ?? null, s.page ?? null, s.section ?? null, s.number ?? null, s.originalTitle ?? null, s.url ?? null, batchId])).affectedRows;
    return n;
  };
  const freeSlug = async (base: string) => {
    for (let n = 2; ; n++) {
      const candidate = `${base}-${n}`;
      if (dbNum(await d.scalar("SELECT COUNT(*) FROM projects WHERE slug = ?", [candidate])) === 0) return candidate;
    }
  };

  const idBySlug = new Map<string | null, number>();
  const now = new Date();
  for (const p of projects) {
    const sources = list(p.sources);
    const key = titleKey(str(p.title));
    let projectId: number | null = null, matchedBy: string | null = null;
    for (const s of sources) {
      const found = await d.one("SELECT project_id FROM project_sources WHERE source_ref = ?", [s.ref ?? null]);
      if (found) { projectId = Number(found.project_id); matchedBy = "source reference"; break; }
    }
    let slug = str(p.slug)!;
    if (projectId === null) {
      const bySlug = await d.one("SELECT id, title_key FROM projects WHERE slug = ?", [slug]);
      if (bySlug && key === bySlug.title_key) { projectId = Number(bySlug.id); matchedBy = "slug"; }
      else if (bySlug) { slug = await freeSlug(slug); report.slugCollisions.push(`${String(p.slug)} -> ${slug}`); }
    }
    if (projectId === null) {
      const byKey = await d.one("SELECT id FROM projects WHERE title_key = ? ORDER BY id LIMIT 1", [key]);
      if (byKey) { projectId = Number(byKey.id); matchedBy = "exact title"; report.exactDuplicatesOfExisting.push(String(str(p.title))); }
    }

    if (projectId === null) {
      projectId = await insertProject(d, p, slug, key, batchId, now);
      await linkSources(projectId, sources);
      report.inserted++;
      if (str(p.contentStatus) === "TOPIC_ONLY") report.needsMoreInformation++;
    } else {
      const changed = (await d.update("UPDATE projects SET title_key = COALESCE(title_key, ?), primary_domain = COALESCE(primary_domain, ?) WHERE id = ? AND (title_key IS NULL OR primary_domain IS NULL)",
        [key, p.domain ?? null, projectId])).affectedRows;
      const linked = await linkSources(projectId, sources);
      if (changed + linked > 0) { report.updated++; report.updatedTitles.push(`${String(p.title ?? null)} (matched by ${matchedBy})`); }
      else report.unchanged++;
    }
    idBySlug.set(str(p.slug), projectId);
    if (sources.length > 1) report.mergedExactDuplicates.push(`${String(p.title ?? null)} — ${sources.length} source occurrences`);

    await link(projectId, taxonomyIds.get(`DOMAIN:${String(p.domain ?? null)}`), "PRIMARY");
    for (const x of (Array.isArray(p.secondaryDomains) ? p.secondaryDomains : []) as unknown[]) await link(projectId, taxonomyIds.get(`DOMAIN:${String(x)}`), "SECONDARY");
    for (const x of (Array.isArray(p.themes) ? p.themes : []) as unknown[]) await link(projectId, taxonomyIds.get(`THEME:${String(x)}`), "TAG");
    for (const x of (Array.isArray(p.technologies) ? p.technologies : []) as unknown[]) await link(projectId, taxonomyIds.get(`TECHNOLOGY:${slugify(String(x))}`), "TAG");
    await media(d, projectId, p);
  }

  for (const n of list(dataset.nearDuplicateCandidates)) {
    const a = idBySlug.get(str(n.a)), b = idBySlug.get(str(n.b));
    report.nearDuplicates.push(`${String(n.aTitle ?? null)}  ↔  ${String(n.bTitle ?? null)}  (${String(n.similarity ?? null)})`);
    if (a !== undefined && b !== undefined && a !== b)
      await d.update("INSERT IGNORE INTO project_duplicate_candidates (project_a_id, project_b_id, similarity) VALUES (?, ?, ?)", [Math.min(a, b), Math.max(a, b), n.similarity ?? null]);
  }

  if (batchId !== null)
    await d.update("UPDATE import_batches SET status = 'COMPLETED', finished_at = CURRENT_TIMESTAMP(6), summary_json = ? WHERE id = ?", [JSON.stringify(report.summary()), batchId]);
}

async function insertProject(d: Db, p: O, slug: string, key: string, batchId: number | null, now: Date): Promise<number> {
  const detailed = p.kind === "detailed";
  const details: O = { technologies: Array.isArray(p.technologies) ? p.technologies : [], themes: Array.isArray(p.themes) ? p.themes : [],
    secondaryDomains: Array.isArray(p.secondaryDomains) ? p.secondaryDomains : [] };
  if (detailed) {
    details.features = Array.isArray(p.features) ? p.features : [];
    details.deliverables = Array.isArray(p.deliverables) ? p.deliverables : [];
    const url = list(p.sources)[0]?.url;
    if (url !== null && url !== undefined) details.sourceUrl = url;
  }
  details.visual = p.visual ?? null;
  const title = str(p.title)!;
  const abs = str(p.abstract);
  const meta = abs ?? `Final-year project idea: ${title}. Detailed information is available on enquiry.`;
  const res = await d.update(`INSERT INTO projects (slug, title, title_key, abstract, category, branch, project_type, catalogue_kind, primary_domain,
      content_status, import_batch_id, featured, status, published, display_order, seo_title, meta_description, details_json, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', TRUE, ?, ?, ?, ?, ?)`, [
    slug, title, key, abs, domainCategory(str(p.domain), detailed), str(p.branch), str(p.projectType),
    detailed ? "DETAILED" : "TOPIC", str(p.domain), str(p.contentStatus), batchId,
    detailed && p.domain === "iot", num(p.order), clip(title, 180),
    meta.length > 320 ? meta.slice(0, 317) + "…" : meta, JSON.stringify(details), now,
  ]);
  return res.insertId;
}

/** Media rows reference either a site-original SVG illustration or a licensed photo; never a fabricated screenshot. */
async function media(d: Db, projectId: number, p: O) {
  if (dbNum(await d.scalar("SELECT COUNT(*) FROM project_media WHERE project_id = ?", [projectId])) > 0) return;
  const v = map(p.visual);
  const illustration = `illustration:${String(v.motif ?? null)}/${String(v.variant ?? null)}`;
  const alt = `Illustration for ${String(p.title ?? null)}`;
  await d.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, width, height) VALUES (?, 'CARD', 'ILLUSTRATION', ?, ?, ?, ?, 1200, 750)",
    [projectId, illustration, clip(alt, 400), "Original illustration, The Project Solution", "Site original"]);
  const photo = str(v.photo);
  const meta = photo !== null && Object.hasOwn(PHOTOS, photo) ? PHOTOS[photo] : null;
  if (meta !== null)
    await d.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, licence_url, width, height) VALUES (?, 'HERO', 'PHOTO', ?, ?, ?, ?, ?, ?, ?)",
      [projectId, `/images/graded/${photo}.webp`, `Representative photo: ${meta[0]}`, meta[1], meta[2], meta[3], meta[4], meta[5]]);
  else
    await d.update("INSERT INTO project_media (project_id, purpose, media_kind, asset_path, alt_text, source, licence, width, height) VALUES (?, 'HERO', 'ILLUSTRATION', ?, ?, ?, ?, 1600, 900)",
      [projectId, illustration, clip(alt, 400), "Original illustration, The Project Solution", "Site original"]);
}

/** Counts read back from the database after the import, compared with the dataset. */
async function verify(d: Db, projects: O[], report: ImportReport) {
  const refs: (string | null)[] = [];
  for (const p of projects) for (const s of list(p.sources)) refs.push(str(s.ref));
  let present = 0;
  for (let i = 0; i < refs.length; i += 500) {
    const chunk = refs.slice(i, i + 500);
    present += dbNum(await d.scalar(`SELECT COUNT(*) FROM project_sources WHERE source_ref IN (${chunk.map(() => "?").join(",")})`, chunk));
  }
  report.dbSourceReferences = present;
  report.dbProjectsLinked = dbNum(await d.scalar("SELECT COUNT(DISTINCT project_id) FROM project_sources WHERE source_ref LIKE 'live:%' OR source_ref LIKE 'ai-ml-%' OR source_ref LIKE 'final-year-%'"));
  report.dbTotals = (await d.query(`SELECT COALESCE(primary_domain,'(none)') AS domain, catalogue_kind AS kind, content_status AS contentStatus, COUNT(*) AS n
      FROM projects GROUP BY primary_domain, catalogue_kind, content_status ORDER BY primary_domain, catalogue_kind`)).map((r) => ({ ...r, n: dbNum(r.n) }));
}

export async function runImport(dryRun: boolean, file?: string): Promise<ImportReport> {
  const dataset = load(file);
  const report = new ImportReport(dryRun, String(dataset.checksum ?? null));
  const projects = list(dataset.projects);
  report.sourceRecords = projects.length;
  for (const p of projects) report.sourceReferences += list(p.sources).length;
  const counts = map(dataset.counts);
  report.expectedRecords = num(counts.records);
  report.expectedSourceReferences = num(counts.sourceReferences);

  validate(dataset, projects, report);
  if (report.invalid.length > 0) { report.outcome = "ABORTED: invalid records"; return report; }
  try {
    await tx(async (d) => {
      await apply(d, dataset, projects, report);
      await verify(d, projects, report);
    }, { rollbackOnly: dryRun });
    report.outcome = dryRun ? "DRY RUN: rolled back, nothing written" : "COMMITTED";
  } catch (e) {
    report.outcome = `FAILED and rolled back: ${(e as Error).message}`;
    report.failed = true;
  }
  return report;
}
