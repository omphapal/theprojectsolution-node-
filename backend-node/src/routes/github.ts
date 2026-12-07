import { Res, type Ctx } from "../http/context";
import { BodyError } from "../http/errors";
import type { Router } from "../http/router";
import { InvalidRepoUrl, inspect, parseRepoUrl } from "../services/github";
import { javaString } from "../utils/text";

/** GitHubController: "check my repository" on the project request form. Advisory; submitting never depends on it. */
async function inspectRoute(ctx: Ctx) {
  const body = await ctx.json();
  const url = body.url;
  try {
    const repo = parseRepoUrl(url === null || url === undefined ? null : javaString(url));
    return new Res(200, await inspect(repo), { "Cache-Control": "no-store" });
  } catch (e) {
    if (!(e instanceof InvalidRepoUrl)) throw e;
    throw new BodyError(400, { status: 400, error: "Bad Request", message: e.message, fieldErrors: { githubUrl: e.message },
      inspection: { status: "INVALID_URL", message: e.message } });
  }
}

export function register(r: Router) {
  r.post("/github/inspect", inspectRoute);
}
