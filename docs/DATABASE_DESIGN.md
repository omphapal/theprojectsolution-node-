# Database design

MySQL 8 / InnoDB, `utf8mb4_0900_ai_ci`; Flyway V1 is `backend/src/main/resources/db/migration/V1__initial_schema.sql`. The runtime uses Hibernate schema validation only.

| Table | Purpose / constraints |
|---|---|
| `admin_users` | Unique username, BCrypt password hash, enabled flag, timestamps |
| `projects` | Unique slug, publication lifecycle, list/filter columns, JSON detail payload, optimistic version and query indexes |
| `taxonomies` | Domain, branch, degree, project type and technology; unique `(kind,slug)`, active ordering |
| `enquiries` | Public contact submissions, generated reference, workflow status and administrator-only notes |
| `custom_requests` | Structured project request plus private attachment metadata and workflow status |
| `cms_records` | Typed FAQ, page, article, testimonial and other frontend CMS records; publication/status indexes |
| `analytics_events` | Consent-gated anonymous page events, path/time indexes, hashed session only |
| `audit_logs` | Actor/action/resource/request ID with time and actor indexes |

No business records are seeded. The first administrator is created only when `ADMIN_USERNAME` and an `ADMIN_PASSWORD` of at least 14 characters are supplied. Existing account passwords are never silently replaced on restart.

## Entity relationship view

```mermaid
erDiagram
  ADMIN_USERS {
    bigint id PK
    varchar username UK
    varchar password_hash
  }
  PROJECTS {
    bigint id PK
    varchar slug UK
    json details_json
    varchar status
  }
  TAXONOMIES {
    bigint id PK
    varchar kind
    varchar slug
  }
  ENQUIRIES {
    bigint id PK
    varchar reference_id UK
    varchar project_slug "soft reference"
  }
  CUSTOM_REQUESTS {
    bigint id PK
    varchar reference_id UK
    json payload_json
    json files_json
  }
  CMS_RECORDS {
    bigint id PK
    varchar resource_type
    varchar slug
    json payload_json
  }
  ANALYTICS_EVENTS {
    bigint id PK
    char session_hash
    varchar page_path
  }
  AUDIT_LOGS {
    bigint id PK
    varchar actor_username
    varchar resource_type
    varchar resource_id
  }
```

The current shape has no enforced project/taxonomy FK because the frontend's CMS uses taxonomy names rather than stable IDs. `enquiries.project_slug` is intentionally a soft reference so archived/deleted project details do not cascade into submission loss. Both relationships need reviewed normalization rules before introducing FK constraints.

## Relationship note

The current frontend submits taxonomy labels/slugs as project strings and has no stable taxonomy IDs in `Project`. V1 therefore indexes the existing project taxonomy fields rather than inventing foreign keys the frontend cannot reliably populate. Before importing a verified project catalogue, normalize category/technology IDs in a new migration and add explicit relationship tables with a reviewed data migration.

## Backups

For the Compose database, create a consistent logical backup with `docker compose exec -T mysql mysqldump --single-transaction --routines --triggers -u root -p"$env:MYSQL_ROOT_PASSWORD" project_solution > .\project_solution-backup.sql` from `backend/`. Restore into a tested empty database with `Get-Content .\project_solution-backup.sql | docker compose exec -T mysql mysql -u root -p"$env:MYSQL_ROOT_PASSWORD" project_solution`. Protect backup files as they contain personal enquiries and uploads metadata; back up the named private storage volume separately.
