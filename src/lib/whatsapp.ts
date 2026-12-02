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
      return `Hi The Project Solution, the Project Finder suggested these projects for me: ${ctx.titles.slice(0, 3).join(", ")}. Please help me choose the right one.`;
    case "technology":
      return `Hi The Project Solution, I want to build a final-year project using ${ctx.name}. Please suggest suitable options.`;
    case "topic":
      return `Hi The Project Solution, I like the topic "${ctx.title.replace(/\.$/, "")}". Can you help me turn it into a final-year project?`;
  }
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
    case "finder": return "about your Project Finder matches";
    case "technology": return `about ${ctx.name} projects`;
    case "topic": return "about this topic";
    default: return "with The Project Solution";
  }
}
