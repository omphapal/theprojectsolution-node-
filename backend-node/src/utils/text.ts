import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export const sha256Hex = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
export const hmacHex = (key: Buffer | string, v: string) => createHmac("sha256", key).update(v, "utf8").digest("hex");
export const randomUrlToken = (bytes: number) => randomBytes(bytes).toString("base64url");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, "utf8"), y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "TPS-" + 10 upper-case hex characters, like the Java references. */
export const newReference = () => "TPS-" + randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();

/** Java String.isBlank(). */
export const isBlank = (s: unknown): boolean => s === null || s === undefined || String(s).trim() === "";

/** Java String.valueOf for the JSON values a Map<String,Object> body can hold. */
export function javaString(o: unknown): string {
  if (o === null || o === undefined) return "null";
  if (typeof o === "string") return o;
  if (typeof o === "number" || typeof o === "boolean") return String(o);
  if (Array.isArray(o)) return "[" + o.map(javaString).join(", ") + "]";
  return "{" + Object.entries(o as Record<string, unknown>).map(([k, v]) => `${k}=${javaString(v)}`).join(", ") + "}";
}

/** Java strip()/trim() equivalent for user text (Unicode whitespace). */
export const strip = (s: string) => s.replace(/^[\s\u00a0\u2000-\u200b\u3000]+|[\s\u00a0\u2000-\u200b\u3000]+$/g, "");

/** Java substring(0, min(max, length)) — counts UTF-16 code units like Java does. */
export const clipTo = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

/** Text value of a body field or null, trimmed, at most `max` characters (CmsController/Taxonomy "value"). */
export function trimmedOrNull(o: unknown): string | null {
  return o === null || o === undefined ? null : javaString(o).trim();
}

/** RFC 4180 cell with spreadsheet-formula neutralising (CSV/formula injection). */
export function csvCell(v: unknown, opts: { allowPhone?: boolean } = {}): string {
  let s = v === null || v === undefined ? "" : v instanceof Date ? formatTimestamp(v) : String(v);
  if (s !== "" && "=+-@\t\r".includes(s[0]) && !(opts.allowPhone && /^\+\d+$/.test(s))) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

/** "2026-12-07 10:15:30.123" in UTC (how java.sql.Timestamp printed with the UTC connection). */
export function formatTimestamp(d: Date): string {
  return d.toISOString().replace("T", " ").replace("Z", "");
}

/** yyyy-MM-dd validation that also rejects impossible dates (Java LocalDate.parse). */
export function parseLocalDate(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d };
}

export function isoDate(d: Date): string { return d.toISOString().slice(0, 10); }

/** Offset like "+05:30" → minutes. */
export function offsetMinutes(offset: string): number {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(offset.trim());
  if (!m) return offset.trim() === "Z" ? 0 : 330;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** Today's date (yyyy-MM-dd) at a fixed UTC offset. */
export function todayAt(offsetMin: number, now = new Date()): string {
  return isoDate(new Date(now.getTime() + offsetMin * 60_000));
}

/** Adds days to a yyyy-MM-dd date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return isoDate(new Date(Date.UTC(y, m - 1, d + days)));
}

/** Midnight of a local date at the offset, as an instant. */
export function startOfDayAt(date: string, offsetMin: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - offsetMin * 60_000);
}

/** Parses a JSON text into an object; anything unparsable or not an object → empty object (Java's catch → new map). */
export function parseObject(raw: unknown): Record<string, unknown> {
  if (raw === null || raw === undefined) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) };
  try {
    const v = JSON.parse(String(raw));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

/** java.time.Instant.toString(): ISO-8601 UTC, fraction only when non-zero ("2026-01-02T03:04:05Z", "…05.120Z"). */
export function instant(d: Date): string {
  const iso = d.toISOString();
  return iso.endsWith(".000Z") ? iso.slice(0, -5) + "Z" : iso;
}

/** JSON like Jackson wrote it: Date values as Instant strings. */
export function toJson(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key: string, v: unknown) {
    const raw = key === "" ? value : this[key];
    return raw instanceof Date ? (Number.isNaN(raw.getTime()) ? null : instant(raw)) : v;
  });
}

/** Java String.trim(): removes code points <= U+0020 at both ends (not Unicode spaces). */
export const javaTrim = (s: string) => s.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, "");
