import { dispatch } from "./dispatch";

/**
 * Next.js Route Handler glue: the API is served by the same Next.js process at two prefixes —
 *  - /backend/*  the address the existing frontend already uses in the browser (no frontend change needed), and
 *  - /api/v1/*   the public, versioned address of the same API.
 * The path after the prefix is passed on still percent-encoded; the router decodes each segment itself.
 */
export function handlerFor(prefix: "/backend" | "/api/v1") {
  const handle = (req: Request) => {
    const pathname = new URL(req.url).pathname;
    const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname;
    return dispatch(req, rest === "" ? "/" : rest);
  };
  return { GET: handle, HEAD: handle, POST: handle, PUT: handle, PATCH: handle, DELETE: handle, OPTIONS: handle };
}
