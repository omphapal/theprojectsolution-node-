/**
 * Runs once when the Next.js server starts. In the Node.js runtime it makes the API dispatcher available to
 * server-rendered pages (src/lib/api/client.ts), so they call the API in-process instead of over HTTP to themselves.
 * Nothing is registered when BACKEND_MODE=spring (pages then use API_BASE_URL, as before).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.BACKEND_MODE === "spring") return;
  const { dispatch } = await import("../backend-node/src/http/dispatch");
  (globalThis as Record<symbol, unknown>)[Symbol.for("tps.backend.dispatch")] = (req: Request, path: string) => dispatch(req, path, { internal: true });
}
