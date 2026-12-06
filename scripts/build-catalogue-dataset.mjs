#!/usr/bin/env node
/**
 * Builds the single catalogue dataset that both the database importer and the frontend use.
 *
 * Inputs (unchanged by this script):
 *   src/data/project-topics.json  — every topic from the two supplied PDFs (scripts/import_project_pdfs.py),
 *                                   exact duplicates already merged with every source reference kept.
 *   src/data/catalogue.json       — the 20 detailed projects captured from the live website.
 *
 * Outputs:
 *   backend/src/main/resources/catalogue/catalogue-dataset.json  — full records, read by CatalogueImporter (Java).
 *   src/data/catalogue-teasers.json                               — public teaser fields only (no features,
 *                                                                   deliverables or other gated detail).
 *   docs/import/classification.csv                                — domain/theme/technology decision per record.
 *
 * Rules (see docs/PROJECT_IMPORT_REPORT.md):
 *   - Nothing is invented. Topic-only entries get technologies only when the title names them.
 *   - Hardware is classified IoT only when the title shows connectivity, or sensing that raises
 *     alerts/monitoring. Other hardware becomes Robotics or Embedded Systems.
 *   - Display titles are cleaned (whitespace, trailing full stop, ALL CAPS, listed spelling fixes);
 *     the original wording is kept on every source reference.
 *
 * Usage: node scripts/build-catalogue-dataset.mjs [--check]
 *   --check  exits 1 if the committed outputs differ from what would be generated.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const topics = read("src/data/project-topics.json");
const live = read("src/data/catalogue.json");

export const DOMAINS = [
  { slug: "iot", name: "IoT & Embedded Systems", order: 1 },
  { slug: "embedded", name: "Embedded & Electronics", order: 2 },
  { slug: "robotics", name: "Robotics", order: 3 },
  { slug: "ai-ml", name: "AI & Machine Learning", order: 4 },
  { slug: "data-science", name: "Data Science", order: 5 },
  { slug: "android", name: "Android Development", order: 6 },
  { slug: "python", name: "Python Development", order: 7 },
  { slug: "web", name: "Web Development", order: 8 },
  { slug: "blockchain", name: "Blockchain", order: 9 },
];

export const THEMES = [
  ["smart-agriculture", "Smart Agriculture", /\b(crop|crops|agri\w*|farm\w*|seed|soil|irrigation|plant|plants|green ?house|pest|livestock|beehive|aquaponics|sprayer|harvest\w*|fertili\w+)\b/],
  ["smart-home", "Smart Home", /\b(home|homes|door|doorbell|light switch|lighting|thermostat|appliance\w*|smart mirror|kitchen|refrigerator\w*|pet feeder|led)\b/],
  ["health-monitoring", "Health Monitoring", /\b(health|patient|ecg|heart|pulse|oximeter|medical|medication|insulin|fitness|fall detection|elderly|senior\w*|hearing|wellness|doctor|doctar|hospital\w*|diet|nutrition|mental|drug|disease)\b/],
  ["personal-safety", "Women & Personal Safety", /\b(women|woman|safety|blind|sos|helmet|child|children|family locator|family safety|emergency|walking cane\w*|social distancing|alcohol)\b/],
  ["environmental", "Environmental Monitoring", /\b(air quality|pollution|water quality|weather|climate|flood|forest|wildlife|environment\w*|ocean\w*|marine|river|reservoir|deforestation|waste|habitat|lake)\b/],
  ["robotics", "Robotics", /\b(robot\w*|robo|drones?|rover|robotic)\b/],
  ["industrial", "Industrial Automation", /\b(industrial|industry|manufacturing|factor(y|ies)|warehouse|inventory|predictive maintenance|quality control|supply chain|mining|motor|construction|3d print\w*)\b/],
  ["smart-energy", "Smart Energy", /\b(energy|solar|grid|battery|power|wind turbine|hvac|renewable|electric)\b/],
  ["smart-campus", "Smart Campus", /\b(campus|classroom|attendance|student\w*|school\w*|universit\w+|e-learning|learning|teacher\w*|education\w*|quiz)\b/],
  ["security", "Security & Surveillance", /\b(security|secure|surveillance|camera\w*|theft|intruder\w*|lock|fingerprint|face (recognition|identification)|facial|authentication|poaching|alarm|cyber\w*|malware|phishing|firewall|password|fraud|spying|ransomware|vulnerability|biometric\w*)\b/],
  ["vehicle", "Vehicle & Transport", /\b(vehicles?|car|cars|parking|traffic|toll|bus|railway|fleet|transport\w*|engine|speed|ride-sharing|scooter|flight|autonomous)\b/],
  ["disaster", "Disaster Detection", /\b(disaster\w*|flood|earthquake|fire|wildfire|evacuation|rescue|borewell|borweel|gas|hazardous|smoke)\b/],
];

/** Technologies are only recorded when the title literally names them. */
const TECH_RULES = [
  ["Arduino", /\barduino\b/i], ["Raspberry Pi", /\braspberry ?pi\b/i], ["ESP32", /\besp32\b/i], ["ESP8266", /\besp8266\b/i],
  ["NodeMCU", /\bnodemcu\b/i], ["RFID", /\brfid\b/i], ["GSM", /\bgsm\b/i], ["GPS", /\bgps\b/i], ["Bluetooth", /\bbluetooth\b/i],
  ["Wi-Fi", /\bwi-?fi\b/i], ["Android", /\bandroid\b/i], ["OpenCV", /\bopencv\b/i], ["ECG module", /\becg\b/i],
  ["Pulse oximeter", /\boximeter\b/i], ["SMS", /\bsms\b/i], ["Django", /\bdjango\b/i], ["Flask", /\bflask\b/i],
  ["Blockchain", /\bblock-?chain\b/i], ["Augmented reality", /\b(ar|augmented reality)\b/], ["Drone", /\bdrones?\b/i],
];

const SPELLING = new Map([
  ["borweel rescue project", "Borewell rescue project"],
  ["iot based virtual doctar", "IoT based virtual doctor"],
  ["iot heart attack predction using sensor", "IoT heart attack prediction using sensors"],
  ["solar based rc lake cleaner robo", "Solar based RC lake cleaner robot"],
  ["green house monitoring system", "Greenhouse monitoring system"],
  ["raspberry pi based face identificationattendance system", "Raspberry Pi based face identification attendance system"],
  ["ai-driven mental health chabot’s and virtual therapists", "AI-driven mental health chatbots and virtual therapists"],
  ["raspberry pi based vehicle starter based face recognition and alcohol sensing withgsm and gps", "Raspberry Pi based vehicle starter with face recognition, alcohol sensing, GSM and GPS"],
  ["conference app: build an app for managing", "Conference App: build an app for managing conferences"],
]);
const ACRONYMS = ["RFID", "GSM", "GPS", "SMS", "ECG", "LED", "IoT", "AI", "RC", "AC", "PCB", "AR", "VR", "HVAC", "NLP", "CMS", "URL", "PDF", "RPG", "TV", "RSS", "3D"];

const norm = (s) => s.normalize("NFKC").replace(/ /g, " ").replace(/\s+/g, " ").trim();
/** Exact-duplicate key: case, whitespace and punctuation insensitive. */
export const titleKey = (s) => norm(s).toLowerCase().replace(/[’'`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function displayTitle(original) {
  const t = norm(original);
  const fixed = SPELLING.get(t.toLowerCase().replace(/\.$/, ""));
  let out = (fixed ?? t).replace(/\.$/, "").replace(/\p{Extended_Pictographic}️?\s*/gu, "").replace(/\bAND\b/g, "and").replace(/\s+/g, " ").trim();
  const letters = out.replace(/[^A-Za-z]/g, "");
  if (letters && letters === letters.toUpperCase() && letters.length > 6) {
    out = out.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  for (const a of ACRONYMS) out = out.replace(new RegExp(`\\b${a}\\b`, "gi"), a);
  out = out.replace(/\bIot\b/g, "IoT").replace(/\bRaspberry pi\b/gi, "Raspberry Pi").replace(/\bwifi\b/gi, "Wi-Fi");
  return out.charAt(0).toUpperCase() + out.slice(1);
}

const slugify = (s) => {
  const full = norm(s).toLowerCase().replace(/[’'`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (full.length <= 90) return full;
  // Cut at a word boundary and drop trailing filler words, so a long title never ends in "-and" or "-with".
  let cut = full.slice(0, 90).replace(/-[^-]*$/, "");
  while (/-(and|with|for|the|of|using|based|in|on|to|a|an|by)$/.test(cut)) cut = cut.replace(/-[^-]+$/, "");
  return cut;
};

const CONNECTED = /\b(iot|wi-?fi|gsm|gps|sms|bluetooth|android|cloud|internet|online|remote|wireless|virtual doctar|virtual doctor|app)\b/i;
const SENSING_ALERT = /\b(monitor\w*|air quality|health)\b/i;
const ROBOT = /\b(robot\w*|robo|rover|drones?)\b/i;
const DATA = /\b(analy[sz]\w*|visuali[sz]\w*|dashboard|forecast\w*|predict\w*|statistic\w*|sentiment|recommendation\w*|data)\b/i;
const WEB = /\b(website|web-based|web|blog|cms|e-commerce website|url shortener|forum|django|flask)\b/i;
const IOT_IN_TITLE = /\b(iot|smart home|home automation|connected)\b/i;

function classifyTopic(title, section, file) {
  const t = title.toLowerCase();
  const secondary = new Set();
  let domain, reason;
  if (file.startsWith("Final")) {
    const connected = CONNECTED.test(t);
    const sensing = SENSING_ALERT.test(t);
    if (ROBOT.test(t)) {
      domain = "robotics"; reason = "hardware title names a robot";
      if (connected) secondary.add("iot");
    } else if (connected || sensing) {
      domain = "iot"; reason = connected ? "hardware title names connectivity (IoT/Wi-Fi/GSM/GPS/SMS/Bluetooth/app)" : "hardware title describes a monitoring system (sensor data watched remotely or continuously)";
    } else {
      domain = "embedded"; reason = "hardware without stated connectivity or monitoring (local control, display or buzzer only)";
    }
    if (/face (recognition|identification|mask)|opencv|human detection/i.test(t)) secondary.add("ai-ml");
    if (/\bandroid\b/i.test(t)) secondary.add("android");
  } else if (section === "IoT") {
    domain = "iot"; reason = "listed in the PDF's IoT section";
    if (/\b(ai|machine learning|predictive|artificial intelligence|deep learning|sentiment)\b/i.test(t)) secondary.add("ai-ml");
    if (ROBOT.test(t)) secondary.add("robotics");
  } else if (section === "Android") {
    domain = "android"; reason = "listed in the PDF's Android section";
    if (IOT_IN_TITLE.test(t)) secondary.add("iot");
    if (/\b(ar|augmented reality)\b/.test(title)) secondary.add("web");
  } else if (section === "Python") {
    if (ROBOT.test(t)) { domain = "robotics"; reason = "Python section, but the title describes a physical robot"; secondary.add("python"); }
    else if (WEB.test(t) && !/web scraping/i.test(t)) { domain = "web"; reason = "Python section, but the title describes a website or web app"; secondary.add("python"); }
    else { domain = "python"; reason = "listed in the PDF's Python section"; if (DATA.test(t)) secondary.add("data-science"); }
  } else {
    domain = "ai-ml"; reason = "listed in the PDF's AI & ML section";
    if (DATA.test(t)) secondary.add("data-science");
    if (ROBOT.test(t) && !/process automation/i.test(t)) secondary.add("robotics");
    if (/\biot\b/i.test(t)) secondary.add("iot");
  }
  secondary.delete(domain);
  return { domain, secondary: [...secondary], reason };
}

function themesOf(text) {
  const t = text.toLowerCase();
  return THEMES.filter(([, , re]) => re.test(t)).map(([slug]) => slug);
}

function techOf(title) {
  return TECH_RULES.filter(([, re]) => re.test(title)).map(([name]) => name);
}

/** Visual motif for the project illustration. Purely presentational; never a fake screenshot. */
function visualOf(title, domain, themes, technologies) {
  const t = title.toLowerCase();
  let motif = "code", variant = "editor";
  if (/\b(stock|crypto\w*|market|portfolio|investment|finance|expense|budget|loan|banking|currency)\b/.test(t)) { motif = "chart"; variant = "candles"; }
  else if (/\b(fruit)\b/.test(t)) { motif = "vision"; variant = "fruit"; }
  else if (/\b(voice|speech|audio|music|podcast|radio|karaoke|song\w*)\b/.test(t)) { motif = "voice"; variant = "wave"; }
  else if (/\b(face|facial|image|images|vision|object detection|camera|video|photo\w*|visual search|mask)\b/.test(t)) { motif = "vision"; variant = /face|facial|mask/.test(t) ? "face" : "boxes"; }
  else if (domain === "robotics" || /\b(robot\w*|drones?|rover)\b/.test(t)) { motif = "robot"; variant = /drone/.test(t) ? "drone" : /arm|hand|leg/.test(t) ? "arm" : "rover"; }
  else if (domain === "android") { motif = "phone"; variant = themes.includes("personal-safety") ? "safety" : themes.includes("health-monitoring") ? "health" : /chat|messag|call|social/.test(t) ? "chat" : /shop|market|delivery|food|grocery|booking|ticket/.test(t) ? "shop" : /map|navigation|travel|locat|transit|parking/.test(t) ? "map" : "dashboard"; }
  else if (domain === "iot" || domain === "embedded") { motif = "board"; variant = technologies.includes("Raspberry Pi") ? "rpi" : technologies.includes("Arduino") ? "arduino" : technologies.some((x) => /ESP|NodeMCU/.test(x)) ? "esp" : themes.includes("smart-agriculture") ? "leaf" : themes.includes("smart-home") ? "home" : themes.includes("health-monitoring") ? "pulse" : "sensor"; }
  else if (domain === "blockchain") { motif = "chain"; variant = "blocks"; }
  else if (themes.includes("security") && /cyber|malware|phishing|firewall|password|ransomware|vulnerab|fraud|threat|sniffer|encryption|authentication/.test(t)) { motif = "shield"; variant = "lock"; }
  else if (/\b(game|games|platformer|puzzle|snake|maze|racing|quiz)\b/.test(t)) { motif = "game"; variant = "grid"; }
  else if (domain === "data-science" || /\b(analy[sz]\w*|forecast\w*|dashboard|predictive models?)\b/.test(t)) { motif = "chart"; variant = "lines"; }
  else if (domain === "ai-ml") { motif = "neural"; variant = /\b(language|text|chat\w*|nlp|translation|summari\w*|sentiment|question)\b/.test(t) ? "text" : "graph"; }
  else if (domain === "web") { motif = "code"; variant = "browser"; }
  const photo = /raspberry ?pi/i.test(title) ? "raspberry-pi-lights" : /arduino/i.test(title) ? "arduino-uno" : /esp32/i.test(title) ? "esp32-devboard" : /nodemcu|esp8266/i.test(title) ? "nodemcu" : /line follow/i.test(title) ? "line-follower" : /robotic (arm|hand)|robot arm/i.test(title) ? "robot-arm" : /drone/i.test(title) ? "drone-flight" : null;
  return { motif, variant, photo };
}

const LIVE_DOMAIN = { android: "android", python: "python", web: "web", "ai-ml": "ai-ml", iot: "iot", blockchain: "blockchain" };

const records = [];
const usedSlugs = new Set();
const uniqueSlug = (base) => { let s = base || "project", n = 2; while (usedSlugs.has(s)) s = `${base}-${n++}`; usedSlugs.add(s); return s; };
const csv = [["slug", "title", "kind", "domain", "secondary", "themes", "technologies", "reason", "sources"]];

// 1. Detailed live-site projects keep their slug and every published field.
for (const p of live.projects) {
  usedSlugs.add(p.slug);
  const domain = LIVE_DOMAIN[p.categorySlug] ?? "web";
  const themes = themesOf(`${p.title} ${p.abstract}`);
  records.push({
    key: titleKey(p.title), slug: p.slug, title: p.title, kind: "detailed", contentStatus: "PUBLISHED",
    domain, secondaryDomains: [], themes, technologies: p.technologies, abstract: p.abstract, category: p.category,
    branch: p.branch, projectType: p.projectType, features: p.features, deliverables: p.deliverables,
    sources: [{ ref: `live:${p.slug}`, file: "theprojectsolution.in/projects.php", page: null, section: p.category, number: p.listingOrder, originalTitle: p.title, url: p.sourceUrl }],
    visual: visualOf(p.title, domain, themes, (p.technologies ?? []).flatMap((x) => techOf(x))),
    order: p.listingOrder,
  });
  csv.push([p.slug, p.title, "detailed", domain, "", themes.join("|"), p.technologies.join("|"), `live-site category ${p.category}`, "1"]);
}

// 2. Topic-only entries from the PDFs.
const liveKeys = new Map(records.map((r) => [r.key, r]));
let order = 1000;
for (const tpc of topics) {
  const first = tpc.sources[0];
  const title = displayTitle(tpc.title);
  const key = titleKey(tpc.title);
  const sources = tpc.sources.map((s) => ({ ref: s.sourceId, file: s.sourceFile, page: s.sourcePage, section: s.sourceSection, number: s.originalNumber, originalTitle: s.originalTitle ?? tpc.title }));
  if (liveKeys.has(key)) { liveKeys.get(key).sources.push(...sources); continue; }
  const { domain, secondary, reason } = classifyTopic(tpc.title, first.sourceSection, first.sourceFile);
  const themes = themesOf(tpc.title);
  const technologies = techOf(tpc.title);
  records.push({
    key, slug: uniqueSlug(slugify(title)), title, kind: "topic", contentStatus: "TOPIC_ONLY",
    domain, secondaryDomains: secondary, themes, technologies, sources,
    visual: visualOf(title, domain, themes, technologies), order: order++,
  });
  csv.push([records.at(-1).slug, title, "topic", domain, secondary.join("|"), themes.join("|"), technologies.join("|"), reason, String(sources.length)]);
}

// 3. Near-duplicate candidates for manual review (never merged automatically).
function similarity(a, b) {
  const A = new Set(a.split(" ").filter((w) => w.length > 2)), B = new Set(b.split(" ").filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}
const near = [];
for (let i = 0; i < records.length; i++) for (let j = i + 1; j < records.length; j++) {
  const s = similarity(records[i].key, records[j].key);
  if (s >= 0.7) near.push({ a: records[i].slug, b: records[j].slug, aTitle: records[i].title, bTitle: records[j].title, similarity: Math.round(s * 100) / 100 });
}

const sourceCount = records.reduce((n, r) => n + r.sources.length, 0);
const dataset = {
  version: 1,
  generatedFrom: ["src/data/project-topics.json", "src/data/catalogue.json"],
  domains: DOMAINS,
  themes: THEMES.map(([slug, name], i) => ({ slug, name, order: i + 1 })),
  counts: { records: records.length, detailed: records.filter((r) => r.kind === "detailed").length, topics: records.filter((r) => r.kind === "topic").length, sourceReferences: sourceCount },
  nearDuplicateCandidates: near,
  projects: records.map(({ key, ...r }) => ({ titleKey: key, ...r })),
};
dataset.checksum = createHash("sha256").update(JSON.stringify(dataset.projects)).digest("hex").slice(0, 16);

const teasers = {
  checksum: dataset.checksum, domains: DOMAINS, themes: dataset.themes,
  projects: records.map((r) => ({
    slug: r.slug, title: r.title, kind: r.kind, contentStatus: r.contentStatus, category: r.category ?? null, domain: r.domain, secondaryDomains: r.secondaryDomains, themes: r.themes,
    technologies: r.technologies, abstract: r.abstract ?? null, branch: r.branch ?? null, visual: r.visual, order: r.order,
  })),
};

const outputs = [
  ["backend/src/main/resources/catalogue/catalogue-dataset.json", JSON.stringify(dataset, null, 1) + "\n"],
  ["src/data/catalogue-teasers.json", JSON.stringify(teasers) + "\n"],
  // No public titles file: the catalogue is locked, and names reach a browser only through its own lead session.
  ["docs/import/classification.csv", csv.map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n") + "\n"],
];
if (process.argv.includes("--check")) {
  let stale = false;
  for (const [p, body] of outputs) { let cur = ""; try { cur = readFileSync(join(ROOT, p), "utf8"); } catch {} if (cur !== body) { console.error(`stale: ${p}`); stale = true; } }
  process.exit(stale ? 1 : 0);
}
for (const [p, body] of outputs) { mkdirSync(dirname(join(ROOT, p)), { recursive: true }); writeFileSync(join(ROOT, p), body); }
const byDomain = {}; for (const r of records) byDomain[r.domain] = (byDomain[r.domain] ?? 0) + 1;
console.log(JSON.stringify({ ...dataset.counts, byDomain, nearDuplicateCandidates: near.length, checksum: dataset.checksum }, null, 1));
