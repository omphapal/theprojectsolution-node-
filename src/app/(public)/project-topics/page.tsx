import { permanentRedirect } from "next/navigation";

/**
 * The Idea Lab's 668 topics are now catalogue records with their own project pages (imported into MySQL).
 * Old links keep working: /project-topics?q=…&category=… → /projects?kind=topic with the equivalent filter.
 */
const CATEGORY: Record<string, string> = {
  "Healthcare & Assistive Technology": "theme=health-monitoring", "Agriculture Technology": "theme=smart-agriculture",
  "Automotive & Transportation": "theme=vehicle", "Electrical & Renewable Energy": "theme=smart-energy", "Industrial Automation": "theme=industrial",
  Cybersecurity: "theme=security", Robotics: "track=robotics", IoT: "track=iot", Arduino: "track=embedded", "Raspberry Pi": "track=embedded",
  "RFID & Automation": "track=embedded", Android: "track=android", Python: "track=python", "AI & Machine Learning": "track=ai-ml",
  "Data Science": "track=data-science", "Computer Vision": "track=ai-ml", "Web Development": "track=web",
};

export default async function IdeaLab({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const parts = ["kind=topic"];
  if (one(sp.q)) parts.push(`q=${encodeURIComponent(one(sp.q))}`);
  if (CATEGORY[one(sp.category)]) parts.push(CATEGORY[one(sp.category)]);
  permanentRedirect(`/projects?${parts.join("&")}`);
}
