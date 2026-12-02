# Project Solution API

The Java 17 / Spring Boot 4.2 backend for the Next.js application. For endpoint evidence and remaining frontend contracts, see `../docs/FRONTEND_BACKEND_MAPPING.md` and `../docs/IMPLEMENTATION_REPORT.md`.

## Windows PowerShell local development

Requirements: JDK 17, Windows PowerShell, Docker Desktop with Linux containers for Compose and MySQL Testcontainers. Maven is provided by the checked-in wrapper.

```powershell
java -version
.\mvnw.cmd -v
Copy-Item .env.example .env
# Edit .env and replace every placeholder before starting services.
docker compose up -d mysql
docker compose up -d --build
.\mvnw.cmd test
.\mvnw.cmd clean package
Start-Process http://localhost:8080/api/swagger-ui.html
docker compose down
```

The Compose file builds/starts both database and API with `docker compose up -d --build`. It binds local ports to loopback. Set `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` (minimum 14 characters) in the local `.env` before first startup. Restarting with an existing username does not replace its password. There is no source-controlled default administrator.

For a separately installed MySQL 8 database, create a database named `project_solution` with `utf8mb4_0900_ai_ci`, create a least-privileged application user, and set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in the process environment before running the wrapper. Flyway applies migrations at application startup; schema changes must be new versioned migration files.

Example one-time SQL from a privileged MySQL prompt (replace the password securely before execution):

```sql
CREATE DATABASE project_solution CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'project_solution'@'localhost' IDENTIFIED BY 'REPLACE_WITH_A_LONG_UNIQUE_SECRET';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON project_solution.* TO 'project_solution'@'localhost';
```

Set the application variables in the current PowerShell process from your secret manager or local environment. Do not put production secrets into command history or commit them. Flyway runs automatically when `spring-boot:run` starts; `mvnw flyway:migrate` is intentionally not used because this project does not declare the separate Flyway Maven plugin.

## Configuration

`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `SERVER_PORT`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_DISPLAY_NAME`, `SESSION_COOKIE_SECURE`, `FRONTEND_URL`, and `STORAGE_LOCATION` are supported. `SESSION_COOKIE_SECURE=true` is required behind HTTPS in production. Keep `.env`, database backups, and `storage/` private.

For local installation, use root `.env.example` only as guidance for public site configuration; copy `backend/.env.example` to `backend/.env`. The Next frontend's `API_BASE_URL` should target `http://localhost:8080/api` in development; its same-origin `/backend/*` proxy handles browser requests and session cookies.

## Data and operations

- No project, CMS, account or analytics fixtures are inserted into business tables. Empty public catalogue responses are truthful until records are added.
- Custom-request files are private in `STORAGE_LOCATION`; names are replaced by random UUIDs. The current admin UI shows metadata but does not provide a private download workflow.
- Actuator endpoints are `/api/actuator/health`, `/api/actuator/info`, and `/api/actuator/metrics`; health details are hidden.
- Swagger UI: `/api/swagger-ui.html`; OpenAPI JSON: `/api/v3/api-docs`. Restrict docs access at the production edge.
- Backup and restore guidance: `../docs/DATABASE_DESIGN.md`.
