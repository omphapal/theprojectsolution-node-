import { z } from "zod";
import { Unreadable, ValidationError } from "./errors";

/**
 * Request-body validation with Zod, answering like Spring's @Valid:
 *   400 { message: "Request validation failed", fields: { name: "must not be blank" } }
 * Constraint messages are the Jakarta Bean Validation defaults the Java records used. A value of the wrong JSON type
 * for a field without a constraint (e.g. "enabled": "maybe") is a 400 "Request body is missing or invalid", as
 * Jackson refused it before validation ran.
 */

const TYPE = "__type__";
const BLANK = "must not be blank";
const NULL = "must not be null";

/** @NotBlank String */
export const notBlank = () => z.string({ error: BLANK }).refine((s) => s.trim().length > 0, BLANK);
/** @NotBlank @Size(max) String */
export const notBlankMax = (max: number) => notBlank().refine((s) => s.length <= max, `size must be between 0 and ${max}`);
/** @Size(max) String (optional) */
export const maxLen = (max: number) => z.string({ error: TYPE }).max(max, `size must be between 0 and ${max}`).nullish();
/** @NotNull */
export const notNull = <T extends z.ZodType>(t: T) => t.nullish().refine((v) => v !== null && v !== undefined, NULL);

/** Optional value of a fixed JSON type (no constraint): a wrong type is "unreadable". */
export const optString = () => z.string({ error: TYPE }).nullish();
export const optBool = () => z.boolean({ error: TYPE }).nullish();
export const optInt = () => z.number({ error: TYPE }).int(TYPE).nullish();
export const optNumber = () => z.number({ error: TYPE }).nullish();
export const optStringList = () => z.array(z.string({ error: TYPE }), { error: TYPE }).nullish();

export function parse<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    if (issue.message === TYPE || (issue.code === "invalid_type" && !issue.message.startsWith("must"))) throw new Unreadable();
    const key = issue.path.map(String).join(".") || "body";
    if (!(key in fields)) fields[key] = issue.message;
  }
  throw new ValidationError(fields);
}

export { z };
