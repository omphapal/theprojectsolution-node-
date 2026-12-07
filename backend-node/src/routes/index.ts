import { Router } from "../http/router";
import * as admin from "./admin";
import * as analytics from "./analytics";
import * as auth from "./auth";
import * as catalogue from "./catalogue";
import * as catalogueAdmin from "./catalogueAdmin";
import * as cms from "./cms";
import * as customRequests from "./customRequests";
import * as enquiries from "./enquiries";
import * as github from "./github";
import * as leads from "./leads";
import * as media from "./media";
import * as projects from "./projects";
import * as system from "./system";

/** Every API route, mounted at /backend/* and /api/v1/*. Specific routes win over the CMS catch-all (/admin/*resource). */
export function buildRouter(): Router {
  const r = new Router();
  for (const m of [system, auth, leads, catalogue, catalogueAdmin, projects, cms, enquiries, customRequests, github, analytics, media, admin]) m.register(r);
  return r;
}
