import type { Ctx } from "./context";

/**
 * A small router with Spring MVC's matching rules:
 *  - "/admin/projects/:id" binds a path variable; ":kind(faqs|testimonials)" restricts it with a regular expression;
 *    "/admin/*rest" is a catch-all (Spring's {*resource}).
 *  - When several patterns match, the most specific wins: no catch-all over catch-all, then fewer variables, then
 *    more literal characters (so /admin/leads/stats beats /admin/leads/:id, and both beat /admin/*rest).
 *  - A path that matches a route only for other methods answers 405.
 */

export type Handler = (ctx: Ctx) => Promise<unknown> | unknown;

type Segment = { literal: string } | { param: string; pattern?: RegExp } | { rest: string };
type Route = { method: string; pattern: string; segments: Segment[]; handler: Handler; score: [number, number, number] };

function compile(pattern: string): { segments: Segment[]; score: [number, number, number] } {
  const parts = pattern.split("/").filter(Boolean);
  let params = 0, literal = 0, catchAll = 0;
  const segments: Segment[] = parts.map((p) => {
    if (p.startsWith("*")) { catchAll = 1; return { rest: p.slice(1) }; }
    if (p.startsWith(":")) {
      params++;
      const m = /^:([A-Za-z]+)(?:\((.+)\))?$/.exec(p);
      if (!m) throw new Error(`Bad route segment ${p}`);
      return { param: m[1], pattern: m[2] ? new RegExp(`^(?:${m[2]})$`) : undefined };
    }
    literal += p.length;
    return { literal: p };
  });
  return { segments, score: [catchAll, params, -literal] };
}

function match(segments: Segment[], parts: string[]): Record<string, string> | null {
  const params: Record<string, string> = {};
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if ("rest" in s) { params[s.rest] = parts.slice(i).join("/"); return params; }
    if (i >= parts.length) return null;
    if ("literal" in s) { if (s.literal !== parts[i]) return null; continue; }
    if (parts[i] === "") return null;
    if (s.pattern && !s.pattern.test(parts[i])) return null;
    params[s.param] = parts[i];
  }
  return segments.length === parts.length ? params : null;
}

export class Router {
  private routes: Route[] = [];

  add(method: string, pattern: string, handler: Handler) {
    const { segments, score } = compile(pattern);
    this.routes.push({ method: method.toUpperCase(), pattern, segments, handler, score });
    return this;
  }
  get(p: string, h: Handler) { return this.add("GET", p, h); }
  post(p: string, h: Handler) { return this.add("POST", p, h); }
  put(p: string, h: Handler) { return this.add("PUT", p, h); }
  patch(p: string, h: Handler) { return this.add("PATCH", p, h); }
  delete(p: string, h: Handler) { return this.add("DELETE", p, h); }

  /** The best route for this method and path; "method" when only other methods match; null when nothing matches. */
  resolve(method: string, path: string): { handler: Handler; params: Record<string, string>; pattern: string } | "method" | null {
    const parts = path.split("/").filter((p, i, a) => !(p === "" && (i === 0 || i === a.length - 1)));
    let decoded: string[];
    try { decoded = parts.map((p) => decodeURIComponent(p)); } catch { return null; }
    let best: { route: Route; params: Record<string, string> } | null = null;
    let otherMethod = false;
    const m = method === "HEAD" ? "GET" : method;
    for (const r of this.routes) {
      const params = match(r.segments, decoded);
      if (!params) continue;
      if (r.method !== m) { otherMethod = true; continue; }
      if (!best || compare(r.score, best.route.score) < 0) best = { route: r, params };
    }
    if (best) return { handler: best.route.handler, params: best.params, pattern: best.route.pattern };
    return otherMethod ? "method" : null;
  }

  list() { return this.routes.map((r) => `${r.method} ${r.pattern}`); }
}

function compare(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
