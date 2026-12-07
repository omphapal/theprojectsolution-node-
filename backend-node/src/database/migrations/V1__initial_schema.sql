CREATE TABLE admin_users (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_admin_users_username UNIQUE (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE projects (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(180) NOT NULL,
  title VARCHAR(220) NOT NULL,
  abstract VARCHAR(700) NULL,
  category VARCHAR(140) NULL,
  branch VARCHAR(140) NULL,
  degree VARCHAR(100) NULL,
  project_type VARCHAR(100) NULL,
  thumbnail_url VARCHAR(2048) NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  published BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INT NOT NULL DEFAULT 0,
  seo_title VARCHAR(220) NULL,
  meta_description VARCHAR(320) NULL,
  details_json JSON NOT NULL,
  published_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  version BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT uq_projects_slug UNIQUE (slug),
  CONSTRAINT chk_projects_status CHECK (status IN ('DRAFT','PUBLISHED','UNPUBLISHED','ARCHIVED')),
  INDEX ix_projects_public (published, status, display_order, published_at),
  INDEX ix_projects_category (category, published, status),
  INDEX ix_projects_branch (branch, published, status),
  INDEX ix_projects_degree (degree, published, status),
  INDEX ix_projects_type (project_type, published, status),
  INDEX ix_projects_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE taxonomies (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(32) NOT NULL,
  slug VARCHAR(160) NOT NULL,
  name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  image_url VARCHAR(2048) NULL,
  display_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_taxonomy_kind_slug UNIQUE (kind, slug),
  CONSTRAINT chk_taxonomy_kind CHECK (kind IN ('DOMAIN','BRANCH','DEGREE','PROJECT_TYPE','TECHNOLOGY')),
  INDEX ix_taxonomies_active_order (kind, active, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE enquiries (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference_id VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(254) NOT NULL,
  mobile VARCHAR(32) NOT NULL,
  branch VARCHAR(140) NULL,
  domain VARCHAR(140) NULL,
  project_type VARCHAR(100) NULL,
  project_slug VARCHAR(180) NULL,
  message TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'NEW',
  consent_given BOOLEAN NOT NULL,
  internal_notes TEXT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_enquiries_reference UNIQUE (reference_id),
  INDEX ix_enquiries_status_created (status, created_at),
  INDEX ix_enquiries_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE custom_requests (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference_id VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  email VARCHAR(254) NOT NULL,
  mobile VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'NEW',
  payload_json JSON NOT NULL,
  files_json JSON NOT NULL,
  internal_notes TEXT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_custom_requests_reference UNIQUE (reference_id),
  INDEX ix_custom_requests_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cms_records (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  resource_type VARCHAR(48) NOT NULL,
  slug VARCHAR(180) NULL,
  title VARCHAR(220) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  published BOOLEAN NOT NULL DEFAULT FALSE,
  payload_json JSON NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_cms_records_type_slug UNIQUE (resource_type, slug),
  INDEX ix_cms_records_type_state (resource_type, published, status, updated_at),
  INDEX ix_cms_records_title (resource_type, title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE analytics_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_type VARCHAR(48) NOT NULL,
  page_path VARCHAR(512) NOT NULL,
  referrer_host VARCHAR(255) NULL,
  session_hash CHAR(64) NULL,
  viewport VARCHAR(32) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX ix_analytics_created_type (created_at, event_type),
  INDEX ix_analytics_path_created (page_path(160), created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE audit_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_username VARCHAR(80) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource_type VARCHAR(48) NOT NULL,
  resource_id VARCHAR(80) NULL,
  request_id VARCHAR(64) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX ix_audit_created (created_at),
  INDEX ix_audit_actor (actor_username, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
