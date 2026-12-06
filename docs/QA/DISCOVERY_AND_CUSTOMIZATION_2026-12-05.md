# Project discovery and customization: audit, build and verification (2026-12-05)

Scope: **Unlock Projects** (the 7-step wizard at `/finder`), the new one-page **Customize My Project** form
(`/custom-project`), GitHub repository inspection, uploads, the requirement summary, WhatsApp hand-off, and the admin
side of custom requests. "Verified" below means a test or a live check was actually run; the commands are listed at
the end.

## 1. What changed for students

| Journey | Before | Now |
|---|---|---|
| Unlock Projects (`/finder`) | Called "Customize My Project". Step 2 offered four fixed options (existing / modify / custom / new). | Renamed. Step 2 lists the project types that really exist in the catalogue for the chosen domain, with counts (`GET /catalogue/project-types`), plus "Not sure yet" and "Something else" (always available, also when the API is down, with a retry link). The four starting approaches stay as an optional second question. Step 3 adds the submission deadline and college guidelines. Step 4 accepts custom technologies. Step 5 adds budget, hardware availability (hardware domains only) and the circuit diagram deliverable (hardware only). Step 6 shows each match's summary, stack, reasons and a Compare toggle; the chosen project type adds +25 to the score. Answers survive reloads and Back/Next (sessionStorage). A failed save keeps everything and offers WhatsApp with the answers plus a retry. |
| Customize My Project (`/custom-project`) | A 9-step brief (`CustomProjectWizard`) whose submit no longer matched the API. | One page, one submit: idea, domain, technologies (+ custom), optional GitHub repository with "Check repository", optional images and PDFs (drag and drop, previews, size, remove/replace), requirements, optional details (budget, difficulty, level, hardware, time, deliverables), name, WhatsApp number, optional email, consent. Success shows the reference, the 9-section requirement summary and a WhatsApp hand-off. Failure keeps the text (also as a draft on the device), says nothing was saved, and offers retry and WhatsApp. |

Links: the highlighted "Customize My Project" navigation item, header, hero, footer, 404 page and project pages now go
to `/custom-project` (project pages pass `?base=<slug>`, which names the project and preselects its domain). Unlock
Projects is in the Explore menu, the footer, the projects empty state and the home teaser. `/finder?base=` and
`/finder?domain=` still work, so no URL broke.

## 2. Backend additions

- `GET /catalogue/project-types?domain=` – keyword and theme types per domain counted over the live catalogue; unknown domains return an empty list.
- `POST /github/inspect` – public metadata, languages, file tree, README and up to 3 dependency manifests via the GitHub REST API. Fixed API base, no redirects followed, size caps, timeouts, cache, optional `GITHUB_TOKEN`. Repository code is never executed or downloaded as an archive. Statuses: `PUBLIC_RETRIEVED`, `NOT_FOUND_OR_PRIVATE`, `PRIVATE_REQUIRES_AUTHORIZATION`, `RATE_LIMITED`, `UNAVAILABLE`, `INVALID_URL`.
- `POST /requests/custom` (rewritten) – multipart `payload` + `files`. Validation, honeypot and timing check, idempotency through `submissionKey`, file checks (extension + declared type + signature), UUID file names, SHA-256, `custom_request_files` rows, status history, deterministic 9-section summary. Files written to disk are removed if the save fails.
- Admin: request detail, private download (`attachment`, `nosniff`, `CSP sandbox`, `no-store`), and the generic admin table shows a "Details" row with attachments, repository status and summary.
- Migration `V5__customize_requests_files_and_repositories.sql` (additive: nullable email, new columns, one new table, backfill from `files_json`).

## 3. Bugs found and fixed

| # | Bug | Effect | Fix | Regression check |
|---|---|---|---|---|
| 1 | Next's `/backend` rewrite cut request bodies at 10 MB (`Request body exceeded 10MB … Only the first 10MB will be available`). | Any Customize submission with more than 10 MB of files failed with a 500 after 30 s; an 11 MB file gave 500 instead of the 413 message. | `experimental.proxyClientMaxBodySize: "90mb"` in `next.config.ts`, matching the API's `max-request-size`. | Live: 5 × 9.5 MB (49.8 MB) → 201 with all 5 files stored; 11 MB file → 413 with the student-facing message in 0.1 s. |
| 2 | Admin status changes for custom requests and enquiries were not persisted (no transaction around the dirty entity). | Status appeared to change, then reverted. | `@Transactional` on both PATCH endpoints; status history written. | `CustomizeIntegrationTest` (status persists). |
| 3 | `UploadPolicy.safeName` stripped combining marks. | Devanagari/accented file names were mangled. | Keep `\p{M}`. | `UploadPolicyAndSummaryTest`. |
| 4 | Stale-repository advice said "Update dependencies" for repositories without any dependency file (seen live on `octocat/Hello-World`). | Inaccurate suggestion. | Advice depends on whether a manifest exists. | `RepoUrlAndAnalysisTest.staleRepositoryAdviceMatchesWhatItContains`. |
| 5 | The old 9-step custom brief posted a payload the API no longer accepted. | Broken page. | Replaced by the one-page form. | e2e Customize tests. |

## 4. Verification results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | passed |
| `npx next build` | passed |
| Playwright e2e (`CI=1 npx playwright test`, API mocked or offline) | **80 / 80 passed**, including Unlock Projects (catalogue types, back/forward, compare, saved enquiry, failed save → WhatsApp + retry, locked matches), Customize My Project (validation, GitHub check, rejected disguised executable, uploads with preview/remove, multipart contents, summary, WhatsApp text without private paths, failed save → nothing claimed, draft restore), `?base=` prefill, axe WCAG 2.2 A/AA on `/finder` and `/custom-project` |
| Backend (`./mvnw test`, Testcontainers MySQL 8.4) | **67 / 67 passed** (7 Customize integration tests with a stub GitHub server covering ok / 404 / private / rate limit / timeout / off-base redirect) |
| Live stack (throwaway MySQL container on 127.0.0.1:3317, fresh V1–V5 migration, catalogue import 688 records, real API, `next start`) | project types for all 8 domains; real GitHub: `octocat/Hello-World` and `spring-projects/spring-petclinic` retrieved (petclinic: Java, Spring Boot, JPA, MySQL, PostgreSQL, Docker, CI detected); missing repo → `NOT_FOUND_OR_PRIVATE`; gitlab, look-alike host, userinfo and localhost URLs → 400; no CSRF → 403. Uploads through the proxy: normal 201; duplicate key → same reference, no new files; 49.8 MB → 201; 11 MB file → 413; executable named `.png` → 400 field error; 8 files on disk, no orphans. Admin: anonymous download 401, download headers correct, traversal 400, unknown file 404. `qa-catalogue-gate.mjs` 33/33. API down → proxy answers 500, which the forms treat as "not saved". Real browser run of both journeys: saved with reference, 9 summary sections, WhatsApp text contains the reference and file names and no private paths; 20 IoT project types; "Fits the project type you chose" reason shown; no page errors. The container and test data were removed afterwards. |

## 5. Not done / blocked (needs a decision or credentials)

- **Private GitHub repositories** are not read. Doing it safely needs a GitHub App or OAuth flow with explicit consent; students are told to submit the address and share access with the mentor directly. No token field exists, by design.
- **GitHub API limit**: without `GITHUB_TOKEN` the server can make 60 GitHub calls per hour (about 8 repository checks). Set a fine-grained, no-permission token in production.
- **File storage** is the local disk (`STORAGE_LOCATION`, a Docker volume in compose). Back it up with the database; object storage would be a separate change. Files are not virus-scanned (only JPG/PNG/WebP/PDF are accepted, signature-checked, and served as attachments with a sandbox CSP).
- **WhatsApp** cannot be sent automatically and cannot carry files from a link; the pages say so and ask the student to attach files in the chat.
- **Request body buffering**: Next buffers up to 90 MB per upload in memory. Lower `UPLOAD_MAX_FILES` / `UPLOAD_MAX_FILE_MB` (and the Next setting) on small servers.
- `src/components/forms/CustomProjectWizard.tsx` is no longer used. It was kept because it had uncommitted edits; delete it when convenient.

## 6. Commands

```
npx tsc --noEmit
npx next build
CI=1 npx playwright test
cd backend && ./mvnw -s local-maven-settings.xml test
# live stack: throwaway mysql:8.4 container on 127.0.0.1:3317, jar with --app.catalogue.import=apply, then the API and
# `next start --port 3102` with API_BASE_URL=http://127.0.0.1:8080/api; scripts/qa-catalogue-gate.mjs; curl checks above.
```
