/**
 * Errors that become JSON answers in the same shape the Spring Boot API produced (ApiExceptionHandler):
 *   { timestamp, status, error, message, path, requestId? }
 * plus the special bodies some controllers returned (fieldErrors for the forms, Spring's "fields" for bean validation).
 */

export const REASON: Record<number, string> = {
  400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict",
  413: "Content Too Large", 415: "Unsupported Media Type", 429: "Too Many Requests", 500: "Internal Server Error", 503: "Service Unavailable",
};

/** Equivalent of Spring's ResponseStatusException. */
export class HttpError extends Error {
  constructor(public status: number, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? REASON[status] ?? "Error");
  }
}

/** A complete JSON body chosen by the controller (e.g. the forms' { status, error, message, fieldErrors }). */
export class BodyError extends Error {
  constructor(public status: number, public body: Record<string, unknown>, public headers: Record<string, string> = {}) {
    super(String(body.message ?? "error"));
  }
}

export const badRequest = (m: string) => new HttpError(400, m);
export const notFound = (m: string) => new HttpError(404, m);
export const forbidden = (m: string) => new HttpError(403, m);
export const conflict = (m: string) => new HttpError(409, m);

/** "Please correct the highlighted fields." with per-field messages (lead forms, Customize My Project). */
export function fieldErrors(errors: Record<string, string>): BodyError {
  return new BodyError(400, { status: 400, error: "Bad Request", message: "Please correct the highlighted fields.", fieldErrors: errors });
}

/** Spring bean-validation failure (@Valid): message "Request validation failed" and a "fields" map. */
export class ValidationError extends Error {
  constructor(public fields: Record<string, string>) { super("Request validation failed"); }
}

/** A request parameter or path variable of the wrong type (?page=abc). */
export class TypeMismatch extends Error {
  constructor() { super("A request parameter has an invalid value"); }
}

/** Body not JSON / missing. */
export class Unreadable extends Error {
  constructor() { super("Request body is missing or invalid"); }
}

export function errorBody(status: number, message: string, path: string, requestId?: string | null): Record<string, unknown> {
  const m: Record<string, unknown> = { timestamp: new Date().toISOString(), status, error: REASON[status] ?? "Error", message, path: `/api${path}` };
  if (requestId && /^[A-Za-z0-9-]{1,64}$/.test(requestId)) m.requestId = requestId;
  return m;
}

/** A multipart body (or one file in it) larger than the configured limit (MaxUploadSizeExceededException → 413). */
export class TooLarge extends Error {}
/** A multipart body that cannot be parsed (MultipartException → 400). */
export class BadMultipart extends Error {}
