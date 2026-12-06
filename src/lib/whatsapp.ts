/**
 * WhatsApp click-to-chat. One place for the destination number and every prefilled message.
 * Number precedence: admin site settings (`whatsapp`) → NEXT_PUBLIC_WHATSAPP_NUMBER → live-site number.
 * The default was verified against www.theprojectsolution.in on 2026-12-02 (wa.me/917030464000).
 */
export const DEFAULT_WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "917030464000").replace(/\D/g, "");

export type WaContext =
  | { kind: "general" }
  | { kind: "project"; title: string }
  | { kind: "customise"; title?: string }
  | { kind: "support" }
  | { kind: "service"; title: string }
  | { kind: "finder"; titles: string[] }
  | { kind: "technology"; name: string }
  | { kind: "topic"; title: string };

export function waMessage(ctx: WaContext): string {
  switch (ctx.kind) {
    case "general":
      return "Hi The Project Solution, I am looking for guidance for my final-year project. Please help me explore suitable project options.";
    case "project":
      return `Hi The Project Solution, I am interested in ${ctx.title}. Please share the abstract, features, technologies, available resources and further details.`;
    case "customise":
      return ctx.title
        ? `Hi, I want to customise "${ctx.title}" according to my college requirements. Please guide me.`
        : "Hi, I want to customise a final-year project according to my college requirements. Please guide me.";
    case "support":
      return "Hi, I need guidance with project development, documentation, PPT and viva preparation. Please share the available support.";
    case "service":
      return `Hi The Project Solution, I would like details about your ${ctx.title} service.`;
    case "finder":
      return `Hi The Project Solution, the project customization wizard suggested these projects for me: ${ctx.titles.slice(0, 3).join(", ")}. Please help me choose the right one.`;
    case "technology":
      return `Hi The Project Solution, I want to build a final-year project using ${ctx.name}. Please suggest suitable options.`;
    case "topic":
      return `Hi The Project Solution, I like the topic "${ctx.title.replace(/\.$/, "")}". Can you help me turn it into a final-year project?`;
  }
}

/** What a student entered in Unlock Projects or Customize My Project, for a WhatsApp message they send themselves. */
export type RequestDetails = {
  kind: "customize" | "unlock";
  reference?: string;
  name?: string;
  course?: string;
  domain?: string;
  projectType?: string;
  selected?: string;
  projectName?: string;
  idea?: string;
  technologies?: string[];
  githubUrl?: string;
  requirements?: string;
  /** File names only. Storage paths or links to uploaded files never go into a WhatsApp message. */
  files?: string[];
};

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
/** Long wa.me links fail to open on some phones; the whole message is kept under this many characters. */
export const WA_MESSAGE_MAX = 1800;

export function requestMessage(d: RequestDetails): string {
  const lines = [
    d.kind === "customize" ? "Hi The Project Solution, I want to customise a project." : "Hi The Project Solution, I am looking for a final-year project.",
    d.reference && `Reference: ${d.reference}`,
    d.name && `Name: ${clip(d.name.trim(), 80)}`,
    d.course && `Course: ${clip(d.course, 60)}`,
    d.domain && `Domain: ${d.domain}`,
    d.projectType && `Project type: ${clip(d.projectType, 80)}`,
    d.selected && `Selected project: ${clip(d.selected, 120)}`,
    d.projectName?.trim() && `Project: ${clip(d.projectName.trim(), 120)}`,
    d.idea?.trim() && `Idea: ${clip(d.idea.trim().replace(/\s+/g, " "), 500)}`,
    d.technologies?.length && `Technologies: ${clip(d.technologies.join(", "), 200)}`,
    d.githubUrl?.trim() && `GitHub: ${clip(d.githubUrl.trim(), 200)}`,
    d.requirements?.trim() && `Requirements: ${clip(d.requirements.trim().replace(/\s+/g, " "), 500)}`,
    d.files?.length && `I will attach these files here: ${clip(d.files.join(", "), 300)}`,
  ].filter(Boolean) as string[];
  return clip(lines.join("\n"), WA_MESSAGE_MAX);
}

export const waUrl = (message: string, number: string = DEFAULT_WHATSAPP) =>
  `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

/** Human-readable purpose, used in accessible labels. */
export function waPurpose(ctx: WaContext): string {
  switch (ctx.kind) {
    case "project": return `about ${ctx.title}`;
    case "customise": return ctx.title ? `about customising ${ctx.title}` : "about customising a project";
    case "support": return "about project support";
    case "service": return `about ${ctx.title}`;
    case "finder": return "about my customization matches";
    case "technology": return `about ${ctx.name} projects`;
    case "topic": return "about this topic";
    default: return "with The Project Solution";
  }
}
