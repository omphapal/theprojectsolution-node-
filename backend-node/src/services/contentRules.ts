import { javaString, parseLocalDate, strip } from "../utils/text";

/**
 * ContentRules: what each kind of website content may contain, so the admin's visual forms can only store safe,
 * well-formed values. Unknown fields are dropped, text is trimmed and length-limited, links must be https://, mailto:,
 * tel: or a path on this site (never javascript:), and contact details are checked.
 */

export class InvalidContent extends Error {}

type Kind = "TEXT" | "LONG" | "URL" | "IMAGE" | "PHONE" | "EMAIL" | "DATE" | "CHOICE";
type Field = { name: string; kind: Kind; max: number; required: boolean; choices: string[] };

const text = (name: string, max: number): Field => ({ name, kind: "TEXT", max, required: false, choices: [] });
const req = (name: string, max: number): Field => ({ name, kind: "TEXT", max, required: true, choices: [] });
const longText = (name: string, max: number, required: boolean): Field => ({ name, kind: "LONG", max, required, choices: [] });
const url = (name: string): Field => ({ name, kind: "URL", max: 500, required: false, choices: [] });
const image = (name: string): Field => ({ name, kind: "IMAGE", max: 500, required: false, choices: [] });
const of = (name: string, kind: Kind): Field => ({ name, kind, max: 254, required: false, choices: [] });
const choice = (name: string, ...choices: string[]): Field => ({ name, kind: "CHOICE", max: 40, required: false, choices });

const RULES: Record<string, Field[]> = {
  SETTING: [
    text("companyName", 120), text("tagline", 200),
    text("heroEyebrow", 80), text("heroTitle", 160), longText("heroLead", 400, false), image("heroImage"),
    text("primaryCtaLabel", 40), url("primaryCtaUrl"), text("secondaryCtaLabel", 40), url("secondaryCtaUrl"),
    of("phone", "PHONE"), of("whatsapp", "PHONE"), of("email", "EMAIL"),
    longText("address", 300, false), text("hours", 120), text("replyNote", 160),
    url("instagram"), url("youtube"), url("linkedin"), url("facebook"),
    longText("footerNote", 300, false),
  ],
  ANNOUNCEMENT: [req("text", 200), text("linkLabel", 40), url("linkUrl"), choice("tone", "info", "offer", "important"), of("startsOn", "DATE"), of("endsOn", "DATE")],
  PROMO: [req("title", 120), longText("text", 400, false), image("image"), text("imageAlt", 200), text("linkLabel", 40), url("linkUrl")],
  FAQ: [req("question", 300), longText("answer", 3000, true), text("category", 60)],
  TESTIMONIAL: [req("name", 120), longText("quote", 800, true), text("role", 120), image("photo")],
};

/** The field used as the record's title in lists, per type. */
export const TITLE_FIELD: Record<string, string> = { SETTING: "companyName", ANNOUNCEMENT: "text", PROMO: "title", FAQ: "question", TESTIMONIAL: "name" };

export const governs = (type: string) => Object.hasOwn(RULES, type);

/** Java's \s (ASCII whitespace only). */
const JAVA_WS = /[ \t\n\x0B\f\r]+/g;

export function clean(type: string, input: Record<string, unknown>): Record<string, unknown> {
  const fields = RULES[type];
  if (!fields) return input;
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = input[f.name];
    let v: string | null = raw === null || raw === undefined ? null : strip(javaString(raw));
    if (v !== null && v === "") v = null;
    if (v === null) { if (f.required) throw new InvalidContent(`${label(f.name)} is required.`); continue; }
    if (v.length > f.max) throw new InvalidContent(`${label(f.name)} can be at most ${f.max} characters.`);
    switch (f.kind) {
      case "TEXT": v = v.replace(JAVA_WS, " "); break;
      case "LONG": v = v.replace(/\r\n/g, "\n"); break;
      case "URL": case "IMAGE":
        if (!safeLink(v, f.kind === "IMAGE")) throw new InvalidContent(`${label(f.name)} must be a link starting with https:// or a page on this website (like /projects).`);
        break;
      case "PHONE": {
        const digits = v.replace(/[\s()+-]/g, "");
        if (!/^\d{10,15}$/.test(digits)) throw new InvalidContent(`${label(f.name)} must be a phone number with 10 to 15 digits.`);
        break;
      }
      case "EMAIL": if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new InvalidContent(`${label(f.name)} is not a valid email address.`); break;
      case "DATE": if (!parseLocalDate(v)) throw new InvalidContent(`${label(f.name)} must be a date.`); break;
      case "CHOICE": if (!f.choices.includes(v)) throw new InvalidContent(`Choose a valid ${label(f.name)}.`); break;
    }
    out[f.name] = v;
  }
  if (type === "ANNOUNCEMENT" && out.startsOn && out.endsOn && String(out.endsOn) < String(out.startsOn))
    throw new InvalidContent("The end date must be on or after the start date.");
  if (type === "SETTING") {
    // Older settings shape used by the public layout: social links as a list.
    const social: { label: string; url: string }[] = [];
    for (const s of ["instagram", "youtube", "linkedin", "facebook"]) if (out[s]) social.push({ label: s[0].toUpperCase() + s.slice(1), url: String(out[s]) });
    if (social.length > 0) out.social = social;
  }
  return out;
}

const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const UNSAFE = /[\s<>"']/;

export function safeLink(v: string, isImage: boolean): boolean {
  if (v.startsWith("/") && !v.startsWith("//")) return !v.includes("\\") && !UNSAFE.test(v);
  if (!SCHEME.test(v)) return false;
  const lower = v.toLowerCase();
  if (lower.startsWith("https://")) {
    // java.net.URI is strict: characters it refuses make the link invalid.
    if (/[\s<>"{}|\\^`]/.test(v)) return false;
    try { const u = new URL(v); return u.hostname !== "" && u.username === "" && u.password === ""; } catch { return false; }
  }
  return !isImage && (lower.startsWith("mailto:") || lower.startsWith("tel:")) && !UNSAFE.test(lower);
}

function label(field: string): string {
  switch (field) {
    case "heroEyebrow": return "Small heading above the title";
    case "heroTitle": return "Main heading";
    case "heroLead": return "Intro text";
    case "heroImage": return "Banner image";
    case "primaryCtaUrl": case "secondaryCtaUrl": case "linkUrl": return "Button link";
    case "phone": return "Phone number";
    case "whatsapp": return "WhatsApp number";
    case "email": return "Email";
    case "startsOn": return "Start date";
    case "endsOn": return "End date";
    default: return field[0].toUpperCase() + field.slice(1).replace(/([A-Z])/g, " $1").toLowerCase();
  }
}
