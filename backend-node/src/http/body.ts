import { Unreadable } from "./errors";

/**
 * @RequestBody Map<String, String>: Jackson turned numbers and booleans into strings and refused objects or arrays.
 * Absent keys stay absent (containsKey semantics); JSON null stays null.
 */
export function stringMap(body: Record<string, unknown>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(body)) {
    if (v === null) out[k] = null;
    else if (typeof v === "string") out[k] = v;
    else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
    else throw new Unreadable();
  }
  return out;
}

/** @RequestBody Map<String, Boolean>: true/false, null, or the strings "true"/"false" (Jackson coercion). */
export function boolMap(body: Record<string, unknown>): Record<string, boolean | null> {
  const out: Record<string, boolean | null> = {};
  for (const [k, v] of Object.entries(body)) {
    if (v === null || typeof v === "boolean") out[k] = v;
    else if (v === "true" || v === "false") out[k] = v === "true";
    else throw new Unreadable();
  }
  return out;
}

export const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
