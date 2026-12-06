-- V3: project catalogue structure, project media, import tracking, leads and project interests.
-- Additive only: no existing table or row is dropped. Existing tables are extended where an
-- equivalent structure already exists (projects, taxonomies); audit_logs remains the admin
-- activity log.

-- Themes (Smart Agriculture, Smart Home, ...) are a new taxonomy kind alongside DOMAIN and TECHNOLOGY.
ALTER TABLE taxonomies DROP CHECK chk_taxonomy_kind;
ALTER TABLE taxonomies ADD CONSTRAINT chk_taxonomy_kind
  CHECK (kind IN ('DOMAIN','BRANCH','DEGREE','PROJECT_TYPE','TECHNOLOGY','THEME'));

CREATE TABLE import_batches (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  batch_key VARCHAR(64) NOT NULL,
  dataset_checksum VARCHAR(32) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL,
  summary_json JSON NULL,
  started_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  finished_at TIMESTAMP(6) NULL,
  CONSTRAINT chk_import_batches_mode CHECK (mode IN ('APPLY')),
  CONSTRAINT chk_import_batches_status CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  INDEX ix_import_batches_started (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE projects
  ADD COLUMN title_key VARCHAR(255) NULL AFTER title,
  ADD COLUMN catalogue_kind VARCHAR(16) NOT NULL DEFAULT 'DETAILED' AFTER project_type,
  ADD COLUMN primary_domain VARCHAR(64) NULL AFTER catalogue_kind,
  ADD COLUMN content_status VARCHAR(32) NOT NULL DEFAULT 'NEEDS_TECHNICAL_REVIEW' AFTER primary_domain,
  ADD COLUMN import_batch_id BIGINT NULL AFTER content_status,
  ADD CONSTRAINT chk_projects_catalogue_kind CHECK (catalogue_kind IN ('DETAILED','TOPIC')),
  ADD CONSTRAINT chk_projects_content_status CHECK (content_status IN
    ('TOPIC_ONLY','NEEDS_DESCRIPTION','NEEDS_TECHNICAL_REVIEW','READY_FOR_PUBLICATION','PUBLISHED')),
  ADD CONSTRAINT fk_projects_import_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches (id),
  ADD INDEX ix_projects_title_key (title_key),
  ADD INDEX ix_projects_domain (primary_domain, published, status, display_order),
  ADD INDEX ix_projects_content_status (content_status);

-- Existing admin-managed records keep their state; published ones are marked as such.
UPDATE projects SET content_status = 'PUBLISHED' WHERE published = TRUE AND status = 'PUBLISHED';

CREATE TABLE project_taxonomies (
  project_id BIGINT NOT NULL,
  taxonomy_id BIGINT NOT NULL,
  role VARCHAR(16) NOT NULL,
  PRIMARY KEY (project_id, taxonomy_id),
  CONSTRAINT chk_project_taxonomies_role CHECK (role IN ('PRIMARY','SECONDARY','TAG')),
  CONSTRAINT fk_project_taxonomies_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  CONSTRAINT fk_project_taxonomies_taxonomy FOREIGN KEY (taxonomy_id) REFERENCES taxonomies (id),
  INDEX ix_project_taxonomies_taxonomy (taxonomy_id, role, project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_sources (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  source_ref VARCHAR(80) NOT NULL,
  source_file VARCHAR(255) NOT NULL,
  source_page INT NULL,
  source_section VARCHAR(120) NULL,
  original_number INT NULL,
  original_title VARCHAR(400) NOT NULL,
  source_url VARCHAR(2048) NULL,
  import_batch_id BIGINT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_project_sources_ref UNIQUE (source_ref),
  CONSTRAINT fk_project_sources_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  CONSTRAINT fk_project_sources_batch FOREIGN KEY (import_batch_id) REFERENCES import_batches (id),
  INDEX ix_project_sources_project (project_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_media (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL,
  purpose VARCHAR(16) NOT NULL,
  media_kind VARCHAR(16) NOT NULL,
  asset_path VARCHAR(512) NOT NULL,
  alt_text VARCHAR(400) NOT NULL,
  source VARCHAR(400) NOT NULL,
  licence VARCHAR(120) NOT NULL,
  licence_url VARCHAR(2048) NULL,
  width INT NULL,
  height INT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT chk_project_media_purpose CHECK (purpose IN ('CARD','HERO','GALLERY')),
  -- SCREENSHOT is reserved for genuine captures of a delivered project, uploaded by an admin.
  CONSTRAINT chk_project_media_kind CHECK (media_kind IN ('ILLUSTRATION','PHOTO','SCREENSHOT')),
  CONSTRAINT uq_project_media_slot UNIQUE (project_id, purpose, asset_path),
  CONSTRAINT fk_project_media_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE project_duplicate_candidates (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  project_a_id BIGINT NOT NULL,
  project_b_id BIGINT NOT NULL,
  similarity DECIMAL(4,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  review_note VARCHAR(500) NULL,
  reviewed_by VARCHAR(80) NULL,
  reviewed_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_duplicate_pair UNIQUE (project_a_id, project_b_id),
  CONSTRAINT chk_duplicate_status CHECK (status IN ('PENDING','KEPT_SEPARATE','CONFIRMED_DUPLICATE')),
  CONSTRAINT fk_duplicate_a FOREIGN KEY (project_a_id) REFERENCES projects (id) ON DELETE CASCADE,
  CONSTRAINT fk_duplicate_b FOREIGN KEY (project_b_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One row per person (identified by normalised mobile number). Personal data lives only here.
CREATE TABLE leads (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(160) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(254) NULL,
  course VARCHAR(120) NOT NULL,
  college VARCHAR(200) NULL,
  academic_year VARCHAR(40) NULL,
  consent_at TIMESTAMP(6) NOT NULL,
  last_activity_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_leads_mobile UNIQUE (mobile),
  INDEX ix_leads_name (full_name),
  INDEX ix_leads_created (created_at),
  INDEX ix_leads_activity (last_activity_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One row per expressed interest: a catalogue project, or a custom request from the customisation wizard.
CREATE TABLE project_interests (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference_id VARCHAR(32) NOT NULL,
  lead_id BIGINT NOT NULL,
  project_id BIGINT NULL,
  kind VARCHAR(16) NOT NULL,
  project_title VARCHAR(400) NOT NULL,
  domain VARCHAR(64) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'NEW',
  requirements TEXT NULL,
  submission_json JSON NOT NULL,
  internal_notes TEXT NULL,
  source_path VARCHAR(255) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_project_interests_reference UNIQUE (reference_id),
  CONSTRAINT chk_project_interests_kind CHECK (kind IN ('PROJECT','CUSTOM')),
  CONSTRAINT chk_project_interests_status CHECK (status IN ('NEW','CONTACTED','PENDING','COMPLETED','CLOSED')),
  CONSTRAINT fk_project_interests_lead FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE,
  CONSTRAINT fk_project_interests_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE SET NULL,
  INDEX ix_project_interests_lead (lead_id, project_id, created_at),
  INDEX ix_project_interests_project (project_id, created_at),
  INDEX ix_project_interests_status (status, created_at),
  INDEX ix_project_interests_domain (domain, created_at),
  INDEX ix_project_interests_kind (kind, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Browser access sessions. Only a SHA-256 of the random token is stored; the token lives in an
-- HttpOnly cookie. prefill_json holds only what this browser itself submitted.
CREATE TABLE lead_sessions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  prefill_json JSON NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_used_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at TIMESTAMP(6) NOT NULL,
  revoked_at TIMESTAMP(6) NULL,
  CONSTRAINT uq_lead_sessions_token UNIQUE (token_hash),
  CONSTRAINT fk_lead_sessions_lead FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE,
  INDEX ix_lead_sessions_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE enquiry_status_history (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  subject_type VARCHAR(24) NOT NULL,
  subject_id BIGINT NOT NULL,
  from_status VARCHAR(24) NULL,
  to_status VARCHAR(24) NOT NULL,
  note TEXT NULL,
  actor_username VARCHAR(80) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT chk_status_history_subject CHECK (subject_type IN ('PROJECT_INTEREST','ENQUIRY','CUSTOM_REQUEST')),
  INDEX ix_status_history_subject (subject_type, subject_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
