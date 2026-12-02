import type { DiscoveryItem } from "@/lib/catalogue";
import { TECH } from "@/lib/tech";

/**
 * Transparent, rule-based project matching. Every point awarded produces a human-readable
 * reason, and the rules are shown to students on the Finder page. No AI service involved.
 */
export type FinderAnswers = {
  level: string;          // diploma | degree | pg | mini
  branch: string;         // live-site branch label or ""
  languages: string[];    // tech slugs
  interests: string[];    // track keys
  experience: string;     // new | some | confident
  build: string;          // software | hardware | either
};

export const LEVELS = [
  { v: "mini", label: "Mini project (2nd / 3rd year)" },
  { v: "diploma", label: "Diploma final year" },
  { v: "degree", label: "BE / BTech final year" },
  { v: "pg", label: "BCA / MCA / MTech" },
];
export const BRANCH_OPTIONS = ["Computer / IT", "AI-ML & Data Science", "Electronics & Telecom", "Electrical", "Instrumentation", "Other"];
export const LANGUAGE_OPTIONS = ["python", "java", "kotlin", "javascript", "php", "cpp"];
export const INTERESTS = [
  { v: "android", label: "Mobile apps", hint: "Android apps people use daily" },
  { v: "ai-ml", label: "AI & data", hint: "Prediction, vision, language" },
  { v: "web", label: "Websites & portals", hint: "Management systems, e-commerce" },
  { v: "iot", label: "IoT & hardware", hint: "Sensors, boards, automation" },
  { v: "python", label: "Desktop & automation", hint: "Python tools and assistants" },
  { v: "blockchain", label: "Security & trust", hint: "Blockchain, verification" },
];
export const EXPERIENCE = [
  { v: "new", label: "Just starting", hint: "I want something I can learn step by step" },
  { v: "some", label: "Comfortable", hint: "I've built small programs before" },
  { v: "confident", label: "Confident", hint: "I want a stretch challenge" },
];
export const BUILDS = [
  { v: "software", label: "Software only" },
  { v: "hardware", label: "Hardware + software" },
  { v: "either", label: "Either is fine" },
];

const HW_BRANCHES = ["Electronics & Telecom", "Electrical", "Instrumentation"];
const ADVANCED = ["deep-learning", "blockchain"];

export type Match = { p: DiscoveryItem; score: number; reasons: string[]; cautions: string[] };

export function matchProjects(items: DiscoveryItem[], a: FinderAnswers): Match[] {
  return items.map((p) => {
    let score = 0;
    const reasons: string[] = [];
    const cautions: string[] = [];
    const n = p.technologies.length;

    if (a.interests.includes(p.track)) { score += 4; reasons.push(`Matches your interest in ${INTERESTS.find((i) => i.v === p.track)?.label.toLowerCase()}`); }

    const langHits = a.languages.filter((l) => p.techSlugs.includes(l));
    if (langHits.length) { score += 3 * langHits.length; reasons.push(`Uses ${langHits.map((l) => TECH.find((t) => t.slug === l)?.name).join(" and ")}, which you selected`); }

    if (a.branch && p.branch === a.branch) { score += 3; reasons.push(`Listed under ${a.branch}`); }
    if (HW_BRANCHES.includes(a.branch)) {
      if (p.hardware) { score += 2; reasons.push("Includes hardware, which electronics-side branches usually expect"); }
      else cautions.push("Software-only — check that your department accepts it for your branch");
    }

    if (a.build === "hardware") { if (p.hardware) { score += 3; reasons.push("Hardware + software, as you asked"); } else score -= 6; }
    if (a.build === "software") { if (!p.hardware) { score += 2; reasons.push("Software only — no components to buy"); } else score -= 6; }

    const advanced = p.techSlugs.some((s) => ADVANCED.includes(s));
    if (a.experience === "new" || a.level === "mini") {
      if (n <= 3 && !advanced) { score += 2; reasons.push(`A smaller stack (${n} technologies) to learn`); }
      if (n >= 4) cautions.push(`${n} technologies to learn — plan extra time`);
      if (advanced) cautions.push("Uses an advanced technology (deep learning or blockchain)");
    }
    if (a.experience === "confident") {
      if (advanced || n >= 4) { score += 2; reasons.push(advanced ? "Uses an advanced technology for a stretch challenge" : `A richer stack (${n} technologies) for a stretch challenge`); }
    }
    if (p.hardware && a.build !== "hardware" && !HW_BRANCHES.includes(a.branch)) cautions.push("Needs physical components");

    return { p, score, reasons, cautions };
  })
    .filter((m) => m.score > 0 && m.reasons.length)
    .sort((x, y) => y.score - x.score || x.p.order - y.p.order);
}

/** Map interests to Idea Lab categories for "more ideas" links. */
export const INTEREST_TOPIC_CATEGORIES: Record<string, string[]> = {
  android: ["Android"],
  "ai-ml": ["AI & Machine Learning", "Data Science", "Computer Vision"],
  web: ["Web Development"],
  iot: ["IoT", "Arduino", "Raspberry Pi", "Robotics"],
  python: ["Python"],
  blockchain: ["Cybersecurity"],
};
