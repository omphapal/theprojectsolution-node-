import type { Teaser } from "./store";

/**
 * Step 2 of Unlock Projects (ProjectTypes): the kinds of project that actually exist in a domain. Each type is a keyword
 * rule over a project's title and abstract (or one of the catalogue's themes), offered only when at least one published
 * project matches it. Only labels and counts leave the server, so the list is safe before the catalogue is unlocked.
 */

type Rule = { key: string; label: string; pattern: RegExp };
export type ProjectType = { key: string; label: string; count: number };

const r = (key: string, label: string, regex: string): Rule => ({ key, label, pattern: new RegExp(regex, "i") });

export const RULES: Record<string, Rule[]> = {
  robotics: [
    r("line-following", "Line Following Robot", "line[- ]follow|follows? a line"),
    r("obstacle-avoiding", "Obstacle Avoiding Robot", "obstacle"),
    r("robotic-arm", "Robotic Arm", "robot(ic)? arm|\\barm with|manipulat|gripper"),
    r("remote-controlled", "Bluetooth / Remote Controlled Robot", "bluetooth|remote[- ]controlled|\\brc\\b|wi-?fi controlled|voice operated"),
    r("autonomous", "Autonomous Robot / Rover", "autonomous|explor|mapping|rover|self-balancing"),
    r("pick-and-place", "Pick and Place / Sorting Robot", "\\bsorts?\\b|pick and place|pick-and-place|warehouse"),
    r("surveillance", "Surveillance / Military Robot", "spy|surveillance|military|battlefield|bomb"),
    r("fire-fighting", "Fire Fighting Robot", "\\bfire\\b"),
    r("cleaning", "Cleaning Robot", "clean"),
    r("human-interaction", "Human Following / Interaction Robot", "human following|people|waiter|interact"),
    r("agricultural", "Agricultural Robot", "seed|sowing|agricultur|sprayer"),
  ],
  iot: [
    r("rfid", "RFID Based System", "\\brfid\\b"),
    r("attendance", "Attendance System", "attendance"),
    r("access-control", "Smart Lock / Access Control", "\\block\\b|door|\\bgate\\b|fingerprint|access control"),
    r("solar", "Solar / Renewable Energy", "solar"),
    r("gsm-alerts", "GSM / SMS Alert System", "\\bgsm\\b|\\bsms\\b"),
    r("raspberry-pi", "Raspberry Pi Vision System", "raspberry pi"),
  ],
  "ai-ml": [
    r("computer-vision", "Computer Vision / Image Recognition", "image|vision|\\bface\\b|recogni|camera|\\bcnn\\b|detection using"),
    r("nlp", "NLP / Chatbot / Text Analysis", "sentiment|chatbot|\\bnlp\\b|\\btext\\b|language|news|speech"),
    r("prediction", "Prediction & Forecasting", "predict|forecast"),
    r("recommendation", "Recommendation System", "recommend"),
    r("fraud", "Fraud / Anomaly Detection", "fraud|anomal"),
  ],
  "data-science": [
    r("prediction", "Prediction & Forecasting", "predict|forecast"),
    r("analytics", "Data Analysis & Dashboards", "dashboard|visuali|analy"),
    r("recommendation", "Recommendation System", "recommend"),
  ],
  android: [
    r("safety", "Safety & Emergency App", "safety|\\bsos\\b|emergency"),
    r("tracker", "Tracker / Planner App", "track|planner|reminder|organi[sz]"),
    r("social", "Social / Community App", "\\bchat\\b|social|sharing|community|donation"),
    r("shopping", "Shopping & Ordering App", "\\bshop|\\border|\\bfood\\b|delivery|commerce"),
    r("learning", "Learning / Education App", "learn|educat|quiz|language|reading"),
    r("health", "Health & Fitness App", "health|medic|fitness"),
  ],
  python: [
    r("game", "Game", "\\bgames?\\b"),
    r("utility", "Utility / Tool", "\\btool\\b|generator|checker|manager|converter"),
    r("data", "Data Analysis & Visualisation", "\\bdata\\b|visuali|dashboard|analy"),
    r("automation", "Automation / Scripting", "automat|\\bbot\\b|scrap"),
    r("security", "Security Tool", "password|security|encrypt|network"),
  ],
  web: [
    r("management", "Management System / Portal", "management|examination|portal|content management"),
    r("ecommerce", "E-commerce Website", "commerce|\\bshop"),
    r("community", "Community / Blog / Chat", "\\bchat\\b|forum|\\bblog\\b|discussion"),
    r("utility", "Web Utility", "url shortener|to-do|todo"),
  ],
  blockchain: [
    r("verification", "Certificate / Document Verification", "certificate|verification"),
    r("voting", "Voting System", "voting|\\bvote\\b"),
  ],
};

const rulesOf = (domain: string | null | undefined) => (domain && Object.hasOwn(RULES, domain) ? RULES[domain] : []);

/** Hardware projects whose primary domain is "embedded" are offered under IoT, like everywhere else on the site. */
export const inScope = (t: Teaser, domain: string) => t.domain === domain || t.secondaryDomains.includes(domain) || (domain === "iot" && t.domain === "embedded");

const text = (t: Teaser) => `${t.title} ${t.abstractText ?? ""}`.toLowerCase();

/** Stable sort by descending count (Java's List.sort is stable too). */
const byCountDesc = <T extends { count: number }>(a: T, b: T) => b.count - a.count;

export function forDomain(domain: string | null, all: Teaser[], themeNames: Map<string, string>): ProjectType[] {
  const out: ProjectType[] = [];
  if (!domain || domain.trim() === "" || domain === "other") return out;
  const scope = all.filter((t) => inScope(t, domain));
  const keyword: ProjectType[] = [];
  for (const rule of rulesOf(domain)) {
    const n = scope.filter((t) => rule.pattern.test(text(t))).length;
    if (n > 0) keyword.push({ key: rule.key, label: rule.label, count: n });
  }
  keyword.sort(byCountDesc);
  out.push(...keyword);
  const themes = new Map<string, number>();
  for (const t of scope) for (const th of t.themes) themes.set(th, (themes.get(th) ?? 0) + 1);
  [...themes.entries()]
    .filter(([k, v]) => v >= 2 && themeNames.has(k))
    .filter(([k]) => domain !== "robotics" || k !== "robotics")
    .map(([k, v]) => ({ key: `theme:${k}`, label: themeNames.get(k)!, count: v }))
    .sort(byCountDesc)
    .forEach((t) => out.push(t));
  return out;
}

export function label(domain: string | null, key: string | null, themeNames: Map<string, string>): string | null {
  if (key === null) return null;
  if (key.startsWith("theme:")) return themeNames.get(key.slice(6)) ?? null;
  return rulesOf(domain).find((x) => x.key === key)?.label ?? null;
}

export function matches(domain: string | null, key: string | null, t: Teaser): boolean {
  if (key === null || key.trim() === "") return false;
  if (key.startsWith("theme:")) return t.themes.includes(key.slice(6));
  return rulesOf(domain).some((x) => x.key === key && x.pattern.test(text(t)));
}
