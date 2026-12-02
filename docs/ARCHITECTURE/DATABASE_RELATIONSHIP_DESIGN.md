# Database relationship design (proposal only)

## Status

The MySQL schema and Spring source are not present in this workspace. This is an additive design proposal to compare with the real schema before writing migrations. It is not an implemented migration and should not be applied without that inspection.

## Suggested relational model

| Entity | Relationships and constraints |
|---|---|
| `projects` | Unique normalized `slug`; lifecycle status; nullable descriptive/SEO fields; created/updated/published timestamps; soft archive/deletion marker if the existing schema requires one. |
| `domains` / `branches` / `project_types` | Unique slugs; optional descriptions and media references; do not hard-delete rows still referenced by projects. |
| `project_domains`, `project_branches`, `project_types` association | Use foreign keys and unique `(project_id, taxonomy_id)` pairs if projects may have multiple classifications. Keep the current single-value shape if the real business model requires it. |
| `technologies` | Unique normalized slug/name; description, category, logo/media reference, SEO metadata as supported. |
| `project_technologies`, `project_tags` | Junction tables with unique pairs; index both traversal directions. Normalize tags if taxonomy governance is required. |
| `project_media` | Project FK, durable storage key/URL, kind, alt text/caption, display order, MIME type, byte size, timestamps. Do not store large file blobs in MySQL unless existing architecture already does. |
| `project_documents` | Project FK, durable storage key/URL, title, kind, size, visibility and ordering; validate every upload server-side. |
| `project_related_projects` | Two project FKs, unique directed pair, self-link check, and service-level cycle policy only if the product needs one. |
| `project_enquiries` or existing enquiry relation | Keep original project FK nullable only when the current enquiry model permits it; archive must not cascade-delete enquiries. |
| `admin_audit_events` | Authenticated admin reference, action, record type/id, timestamp, safe change summary; never store tokens, passwords, or private file bodies. |
| `topic_imports`, `topic_import_occurrences` | Import record plus one row per detected source occurrence, retaining source file/page/number and the link to a draft topic. Retries should use an idempotency key. |

## Index and transaction guidance

- Unique index on normalized project slug.
- Composite indexes for common public filters: `(status, domain_id, updated_at)`, `(status, branch_id, updated_at)`, and relationship-table indexes beginning with each FK.
- Index status plus stable sort keys for admin pagination. Add only after examining actual query plans and data volume.
- Use a transaction for project write + taxonomy/link updates + audit event. Keep file storage outside the DB transaction and use a compensating cleanup or pending-upload state if a later DB step fails.
- Prefer stable keyset pagination for very large mutable catalogues if offset pagination becomes measurably slow; preserve the current page contract until a coordinated API change exists.

## Safety and migration sequence

1. Inspect schema, data volume, current constraints, and backend repositories.
2. Back up a non-production database and capture a baseline.
3. Add nullable columns/tables and indexes without dropping or rewriting existing rows.
4. Backfill in batches and verify counts, uniqueness, and orphan checks.
5. Deploy compatible backend reads/writes, then enable editor fields.
6. Record rollback steps. Roll back code first; remove additive schema only after confirming no deployed code or data depends on it.

No production migration was run in this task.
