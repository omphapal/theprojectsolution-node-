# Live deployment report

**Audit date:** 7 Dec 2026 (Asia/Kolkata)  
**Target:** `https://theprojectsolution.in`  
**Decision:** The available FTP host is not verified as able to run the application. The live PHP site was left unchanged.

## Repository

| Check | Status | Evidence |
|---|---|---|
| Frontend | COMPLETED | Next.js 16.4.6, React 19.3.1, TypeScript, Tailwind CSS 4; Node requirement is `>=22`. |
| Backend | COMPLETED | Spring Boot 4.2.0, Java release 17, REST API under `/api`. |
| Database | COMPLETED | MySQL 8; Flyway migrations V1–V8. |
| Authentication | COMPLETED | Spring Security session authentication, CSRF, BCrypt password encoder, role checks, optional Google sign-in. |
| Upload handling | COMPLETED | API validates JPG/JPEG, PNG, WebP and PDF by extension, declared content type and file signature; uploaded request files use persistent private storage. |
| Admin | COMPLETED | The frontend has an admin console; API endpoints enforce authorization server-side. |
| Deployment package | COMPLETED | Docker Compose defines Next.js, Spring Boot, MySQL, Nginx and backup services. The checked-in deployment guide says this stack has only been exercised as staging. |

The API source includes public project/catalogue/taxonomy/content reads, enquiry and custom-request submission, sign-in/session endpoints, lead/privacy actions, analytics, media, GitHub repository inspection and role-protected `/admin/**` endpoints under `/api`. Flyway V1–V8 define the initial project, taxonomy, enquiry, CMS and analytics tables; visitor analytics; project/catalogue and lead tables; project views; private custom-request files; admin notes, notifications and media; admin account activity; and Google-admin account fields. These migrations were inspected locally; no live database was queried.

## Hosting investigation

| Check | Status | Evidence |
|---|---|---|
| Hosting provider | NOT VERIFIED | The supplied FTP host does not identify a hosting plan or control-panel provider. |
| FTPS connection | COMPLETED | An existing WinSCP session connected using Explicit TLS on port 21. The visible remote path was `/`. |
| Existing website | COMPLETED | The remote listing contains PHP pages including `index.php`, `projects.php`, `about.php`, `contact.php`, `config.php`, and folders such as `admin`, `assets`, `data`, `includes`, and `uploads`. |
| Public web-root mapping | NOT VERIFIED | WinSCP labels the current directory `/ <root>`; it does not establish whether this maps to `public_html` or another document root. |
| Active database and configuration | NOT VERIFIED | The remote listing includes `config.php`; the active database and its type were not verified. `tps_local.db` was seen in the local project pane, not in the remote listing. Configuration contents were not inspected. |
| SSH/SFTP access | NOT VERIFIED | The known session uses FTP with Explicit TLS. No SSH credentials or confirmed SSH service were provided. |
| Hosting Node.js runtime | NOT VERIFIED | FTP files such as `package.json` or `node_modules` do not prove that a Node service can run. |
| Java, MySQL, persistent services, reverse proxy | NOT VERIFIED | FTP access alone cannot establish these capabilities. |
| DNS, domain control and SSL | NOT VERIFIED | Local DNS lookup was denied and the public-site fetch did not complete. No DNS or hosting control-panel access was provided. |
| FTP credential rotation | NOT CONFIRMED | A replacement password was posted in chat, which does not confirm that the hosting password was rotated. No password was used in deployment tooling. |

## Local checks

| Check | Status | Result |
|---|---|---|
| Local runtime tools | COMPLETED | Node 24.15.0, npm 11.12.1, JDK 25.0.2 and Maven 3.9.16 are available; the backend compiler targets Java 17. |
| Frontend type check | COMPLETED | `npm run typecheck` completed without reported TypeScript errors. |
| Frontend production build | FAILED | `npm run build` could not fetch Geist, Geist Mono and Instrument Serif from Google Fonts because network access was unavailable. |
| Frontend end-to-end tests | NOT VERIFIED | `npm test` could not start: Playwright requires a production build, and the build failed. No browser tests ran. |
| Lint | NOT APPLICABLE | No lint script is defined in `package.json`. |
| Backend main-source compilation | COMPLETED | Maven compiled 71 main source files with `javac --release 17` using the available JDK 25. |
| Backend test-source compilation | COMPLETED | Maven compiled 16 test source files. |
| Backend tests | BLOCKED | Maven Surefire 3.6.1 dependencies are missing from the local cache; offline mode cannot retrieve them. |
| Production Compose syntax | COMPLETED | `docker compose ... config --quiet` passed using the non-secret example environment file. |
| Database integration tests | NOT VERIFIED | Docker CLI is installed, but the Docker Desktop Linux engine is unavailable. No database endpoint was provided. |
| Live database migration status | NOT VERIFIED | The source has migrations V1–V8, but no live database was connected or queried. |
| Backend package build | BLOCKED | `mvn -o -DskipTests package` stopped at Surefire dependency resolution; a JAR from this run was not produced. Main-source compilation succeeded separately. |
| API, authentication, forms and upload connectivity | NOT VERIFIED | No API/database service was available to exercise these paths. |
| Production runtime | NOT VERIFIED | No production frontend, API or database was started. |
| Public URL / HTTPS status | NOT VERIFIED | The available web fetch did not complete; DNS lookup was denied. |

## Live changes and backup

| Item | Status |
|---|---|
| Existing live PHP site modified or deleted | NOT APPLICABLE — no live files were changed. |
| New application uploaded | NOT APPLICABLE — no files were uploaded. |
| Live website backup | BLOCKED — WinSCP remained authenticated, but the full remote tree was not transferred and verified; database export method and document-root mapping also need verification. |
| Backup location | INCOMPLETE — a dated private destination was created, but no live files were successfully backed up there. |
| Live cutover / rollback readiness | BLOCKED — there is no verified staging deployment or complete live backup. |

## Required to continue

1. Rotate the FTP password at the hosting provider and update the saved WinSCP session. Confirm only that it is updated; do not send the new secret in chat. The already authenticated session was not used to make remote changes.
2. Obtain hosting-provider confirmation or control-panel access for Node.js 22, Java 17+, MySQL 8, persistent processes, reverse proxy and HTTPS. Prefer SSH/SFTP for a VPS.
3. Once access is secure, identify the real document root, download and verify a complete website backup, and export the active database using the provider-supported method.
4. Build and exercise the complete stack in staging. Resolve the build network dependency and fetch the missing Maven Surefire dependencies, then run the frontend and backend test suites.
5. Cut over only after frontend, backend, database, uploads, admin authentication, forms, HTTPS and rollback have been verified.

The required architecture and environment variables are documented in [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md) and [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md). No live deployment is claimed.

## Update, 7 Dec 2026: Spring Boot → Node.js migration (local only)

Branch `migration/springboot-to-nodejs`. The API now runs inside the Next.js app (`backend-node/`, served at `/backend/*`
and `/api/v1/*`), because Hostinger Business runs Node.js but not Java. The Java backend (`backend/`) is kept unchanged
for rollback. **Nothing was deployed and no live system, database or DNS record was touched.**

| Check | Status | Result |
|---|---|---|
| Node.js API: every Spring endpoint ported | COMPLETED | Route-map unit test: each Java endpoint resolves to a Node route. Map and deliberate differences: [SPRING_TO_NODE_MIGRATION_MAP.md](SPRING_TO_NODE_MIGRATION_MAP.md). |
| Type check | COMPLETED | `npm run typecheck` passes. |
| Production build | COMPLETED | `npm run build` passes with no warnings. The Google Fonts failure is fixed by self-hosting the same fonts (`src/app/fonts/`, OFL licences included); the design is unchanged. |
| Backend unit tests | COMPLETED | `npm run test:backend`: 5 files, 179 tests passed (ported Java tests, route map, BCrypt compatibility with Spring hashes, CSRF/Turnstile/error mapping, storage containment, image headers, backup status). |
| Migration integration tests (MySQL) | NOT TESTED | Written (`backend-node/tests/integration/migrations.test.ts`, scratch `tps_test_*` databases only) but not run: the session's command-safety check refused every command that connects to MySQL. Run `npm run test:backend:integration`. |
| API flow tests against MySQL (forms, uploads, admin, rate limits, cron) | NOT TESTED | Not run for the same reason. Covered by the staging checklist in [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md). |
| Frontend end-to-end tests (Playwright) | NOT TESTED | Not run in this session. |
| Local database `TheProjectSolution` | NOT APPLICABLE | Deliberately not modified or migrated. |
| Hostinger staging / live deployment | BLOCKED | Needs hPanel access by the owner; follow [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md). Items marked VERIFY there (persistent storage path, client IP forwarding, remote MySQL access) are unverified. |
| PHP site backup | BLOCKED | Unchanged from the audit above: must be done in hPanel before staging. |

New documents: [NODE_BACKEND_ARCHITECTURE.md](NODE_BACKEND_ARCHITECTURE.md), [MYSQL_MIGRATION_GUIDE.md](MYSQL_MIGRATION_GUIDE.md),
[HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md), [SPRING_TO_NODE_MIGRATION_MAP.md](SPRING_TO_NODE_MIGRATION_MAP.md);
[ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md) and [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) were extended.
