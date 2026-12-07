# Documentation index

Start here. Documents marked *current* describe the system as it is; *history* documents record past audits and plans
and are kept for reference only.

## Running the site (current)

| Document | For |
| --- | --- |
| [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md) | Deploying the Node.js app on Hostinger Business (staging, cron, cutover) |
| [MYSQL_MIGRATION_GUIDE.md](MYSQL_MIGRATION_GUIDE.md) | Running schema migrations safely on databases left by Flyway |
| [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md) | Putting the site on a VPS with Docker Compose, TLS, DNS, updates, staging |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Environment variables, release checks, rollback, CI |
| [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) | Backups, restore drills, RPO/RTO, recovery steps |
| [SECURITY_OPERATIONS.md](SECURITY_OPERATIONS.md) | Cloudflare, firewall, Turnstile, monitoring, incident response, privacy notes |
| [DEPLOYMENT_REPORT.md](DEPLOYMENT_REPORT.md) | Current repository, FTP-host and local build/test audit |
| [BACKUP_RESTORE.md](BACKUP_RESTORE.md) | Back up and restore the existing FTP-hosted PHP site |
| [ROLLBACK_GUIDE.md](ROLLBACK_GUIDE.md) | Roll back a VPS release or restore the existing PHP site |
| [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) | Frontend, API, database and production secret setup |
| [GOOGLE_ADMIN_LOGIN.md](GOOGLE_ADMIN_LOGIN.md) | Google sign-in for admins, the owner and authorized accounts |
| [DATABASE_OPERATIONS.md](DATABASE_OPERATIONS.md) | MySQL accounts, migrations, catalogue import |
| [ANALYTICS.md](ANALYTICS.md) | What visitor analytics collects and how |

## Using the admin (current)

| Document | For |
| --- | --- |
| [ADMIN/SECURITY_AND_VISITORS_GUIDE.md](ADMIN/SECURITY_AND_VISITORS_GUIDE.md) | Dashboard alerts, Security page, visit history |
| [ADMIN/PROJECT_MANAGEMENT_GUIDE.md](ADMIN/PROJECT_MANAGEMENT_GUIDE.md) | Adding and publishing projects |
| [ADMIN/CONTENT_PUBLISHING_GUIDE.md](ADMIN/CONTENT_PUBLISHING_GUIDE.md) | Website content, FAQs, articles |

## Developing (current)

[ARCHITECTURE.md](ARCHITECTURE.md), [NODE_BACKEND_ARCHITECTURE.md](NODE_BACKEND_ARCHITECTURE.md) (current API),
[SPRING_TO_NODE_MIGRATION_MAP.md](SPRING_TO_NODE_MIGRATION_MAP.md), [BACKEND_ARCHITECTURE.md](BACKEND_ARCHITECTURE.md) (Spring, superseded), [API_MAP.md](API_MAP.md),
[DATABASE_DESIGN.md](DATABASE_DESIGN.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [TEST_STRATEGY.md](TEST_STRATEGY.md),
[ARCHITECTURE/](ARCHITECTURE), [IMAGE_AND_ASSET_LICENSES.md](IMAGE_AND_ASSET_LICENSES.md).

## History (reference only; may not match the current code)

Audits and older reports: `*_AUDIT.md`, historical `*_REPORT.md` files (excluding the current [DEPLOYMENT_REPORT.md](DEPLOYMENT_REPORT.md)), `IMPLEMENTATION_PLAN.md`, `REDESIGN_PLAN.md`, [QA/](QA),
[archive/](archive), [import/](import), [source-live/](source-live), [source-pdfs/](source-pdfs).
