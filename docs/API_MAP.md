# API map

The frontend calls the existing Spring Boot API through `src/lib/api/client.ts`. Server-side calls use `API_BASE_URL` (default `http://localhost:8080/api`). Browser calls use the same-origin `/backend/*` rewrite in `next.config.ts`.

## Observed frontend usage

- Public content: projects, project detail/related, domains, branches, degrees, project types, technologies, articles, FAQs, testimonials and site settings.
- Submissions: `/enquiries`, `/requests/custom`.
- Visitor tracking: `POST /analytics/events` after analytics consent. The documented event is `{type:"page_view", path, referrer, sessionId, viewport}`.
- Admin: existing auth, overview, analytics summary, live visitors, content modules and read-only database endpoints, documented in `docs/API_REQUIREMENTS.md`.

## Analytics failure boundary

This development environment did not have a service listening on `localhost:8080`, so the frontend could not retrieve a Spring response body or server stack trace. The event shape matches the current frontend handoff in `docs/API_REQUIREMENTS.md`; this does not prove a running backend accepts the event or can persist it. Inspect Spring logs and the analytics controller/service/repository/database path in the backend environment to diagnose the reported 500.
