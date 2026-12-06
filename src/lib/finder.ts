import type { DiscoveryItem } from "@/lib/catalogue";

/**
 * "Unlock Projects" wizard data and the offline fallback for recommendations.
 *
 * Recommendations normally come from POST /catalogue/recommend (CatalogueStore#recommend, over the MySQL
 * catalogue). If the API is unreachable, `recommendLocally` applies the same published rules to the same records
 * (the generated teaser dataset), so a student is never shown random or hard-coded picks.
 */
export type WizardAnswers = {
  domain: string;
  /** A catalogue project type from GET /catalogue/project-types (e.g. "smart-parking", "theme:agriculture"), or "custom" / "not-sure". */
  projectType: string;
  /** How the student wants to start: existing / modify / custom / new (optional). */
  approach: string;
  course: string;
  branch: string;
  year: string;
  team: string;
  deadline: string;
  technologies: string[];
  functionality: string;
  complexity: string;
  duration: string;
  budget: string;
  hardware: string;
  collegeRequirements: string;
  deliverables: string[];
  additional: string;
};

export const EMPTY_ANSWERS: WizardAnswers = {
  domain: "", projectType: "", approach: "", course: "", branch: "", year: "", team: "", deadline: "", technologies: [], functionality: "",
  complexity: "", duration: "", budget: "", hardware: "", collegeRequirements: "", deliverables: [], additional: "",
};

export const DOMAIN_OPTIONS = [
  { v: "iot", label: "IoT & Embedded Systems", hint: "ESP32, Arduino, Raspberry Pi, sensors, GSM/GPS", recommended: true },
  { v: "robotics", label: "Robotics", hint: "Bluetooth/Wi-Fi robots, arms, rovers, drones" },
  { v: "ai-ml", label: "Artificial Intelligence & Machine Learning", hint: "Prediction, vision, language, recommendation" },
  { v: "data-science", label: "Data Science", hint: "Dashboards, analytics, forecasting" },
  { v: "android", label: "Android Development", hint: "Mobile apps with Firebase, maps, sensors" },
  { v: "python", label: "Python Development", hint: "Desktop tools, automation, games" },
  { v: "web", label: "Web Development", hint: "Portals, management systems, e-commerce" },
  { v: "blockchain", label: "Blockchain", hint: "Verification, voting, smart contracts" },
  { v: "other", label: "Other / not sure yet", hint: "We'll help you choose" },
];

/** Always offered in step 2, also when the catalogue cannot be reached. */
export const OPEN_PROJECT_TYPES = [
  { key: "not-sure", label: "Not sure yet", hint: "Show me the best matches in this domain" },
  { key: "custom", label: "Something else / my own idea", hint: "Describe it in the next steps" },
];

export const APPROACHES = [
  { v: "existing", label: "An existing project topic", hint: "Pick from our catalogue as it is" },
  { v: "modify", label: "Modify an existing project", hint: "Start from a catalogue project and change it" },
  { v: "custom", label: "A completely customized project", hint: "Built to your college's exact requirements" },
  { v: "new", label: "A new project idea", hint: "You have an idea — we help shape and build it" },
];

export const COURSES = ["BE / BTech", "Diploma", "BCA", "MCA", "MTech / ME", "BSc / MSc", "Other"];
export const BRANCHES = ["Computer / IT", "AI-ML & Data Science", "Electronics & Telecom", "Electrical", "Instrumentation", "Mechanical / Mechatronics", "Other"];
export const YEARS = ["2nd year", "3rd year", "Final year", "Passed out"];
export const TEAMS = [{ v: "individual", label: "Individual" }, { v: "group-2-3", label: "Group of 2–3" }, { v: "group-4+", label: "Group of 4 or more" }];

export const HARDWARE_DOMAINS = ["iot", "embedded", "robotics"];
export const TECH_OPTIONS: Record<string, string[]> = {
  hardware: ["Arduino", "ESP32", "Raspberry Pi", "NodeMCU", "Sensors", "Robotics components", "GSM", "GPS", "RFID", "Bluetooth", "Wi-Fi", "Cloud connectivity"],
  "ai-ml": ["Python", "TensorFlow / Keras", "OpenCV", "scikit-learn", "NLP", "Flask web app"],
  "data-science": ["Python", "pandas", "Matplotlib", "scikit-learn", "Dashboard", "SQL"],
  android: ["Java", "Kotlin", "Firebase", "Google Maps", "SQLite / Room", "Notifications"],
  python: ["Tkinter", "Django", "Flask", "OpenCV", "pandas", "Automation"],
  web: ["React", "Node.js", "PHP", "Django", "MySQL", "MongoDB"],
  blockchain: ["Solidity", "Ethereum", "Web3.js", "React", "MetaMask"],
  other: ["Python", "Java", "Arduino", "Android", "Web", "Database"],
};
export const techOptionsFor = (domain: string) => TECH_OPTIONS[HARDWARE_DOMAINS.includes(domain) ? "hardware" : domain] ?? TECH_OPTIONS.other;

export const COMPLEXITY = [{ v: "basic", label: "Basic" }, { v: "intermediate", label: "Intermediate" }, { v: "advanced", label: "Advanced" }];
export const DURATIONS = ["Under 1 month", "1–3 months", "3–6 months", "More than 6 months"];
export const DELIVERABLES = ["Source code", "Project report (black book)", "PPT presentation", "Circuit diagram", "Hardware kit", "Research / IEEE paper", "Setup & installation support", "Viva preparation"];
/** Deliverables that only make sense for hardware projects. */
export const HARDWARE_DELIVERABLES = ["Circuit diagram", "Hardware kit"];
export const DEADLINES = ["Within 2 weeks", "Within 1 month", "1–2 months", "3 months or more", "Not fixed yet"];
export const BUDGET_RANGES = ["Under ₹3,000", "₹3,000–₹6,000", "₹6,000–₹10,000", "Above ₹10,000", "Not sure"];
export const HARDWARE_AVAILABILITY = ["I have all components", "I have some components", "I need all components", "Not sure"];

export type Recommendation = DiscoveryItem & { score: number; reasons: string[] };

const STOP = new Set(["with", "using", "based", "system", "project", "projects", "that", "this", "from", "into", "want", "need", "should", "would", "which", "have", "build", "create", "develop", "and", "the", "for"]);

/** Same rules as CatalogueStore#recommend (backend). */
export function recommendLocally(items: DiscoveryItem[], domain: string, technologies: string[], requirements: string, branch: string, limit = 6): Recommendation[] {
  const words = [...new Set(requirements.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length >= 4 && !STOP.has(w)))];
  const hw = HARDWARE_DOMAINS.includes(domain);
  const electronics = /(electronic|electrical|instrument|e&tc|entc|mechatronic)/i.test(branch);
  const out: Recommendation[] = [];
  for (const p of items) {
    let score = 0; const reasons: string[] = [];
    if (domain && domain !== "other") {
      if (p.domain === domain || (domain === "iot" && p.domain === "embedded")) { score += 40; reasons.push("In your chosen domain"); }
      else if (p.secondaryDomains.includes(domain)) { score += 22; reasons.push("Also relevant to your chosen domain"); }
      else if (hw && HARDWARE_DOMAINS.includes(p.domain)) { score += 12; reasons.push("Related hardware project"); }
      else continue;
    }
    const hay = `${p.title} ${p.abstract ?? ""} ${p.technologies.join(" ")} ${p.themes.join(" ")}`.toLowerCase();
    for (const t of technologies) {
      const k = t.toLowerCase();
      if (p.technologies.some((x) => x.toLowerCase().includes(k)) || new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(hay)) { score += 15; reasons.push(`Uses ${t}, which you selected`); }
    }
    const matched = words.filter((w) => hay.includes(w)).slice(0, 3);
    if (matched.length) { score += matched.length * 10; reasons.push(`Matches your requirements: ${matched.join(", ")}`); }
    if (p.kind === "detailed") { score += 8; reasons.push("Full project details and deliverables available"); }
    if (electronics && hw && HARDWARE_DOMAINS.includes(p.domain)) { score += 5; reasons.push("Suits an electronics/electrical branch"); }
    if (score > 0) out.push({ ...p, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, limit);
}
