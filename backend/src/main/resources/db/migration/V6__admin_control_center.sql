-- V6: admin control center (notifications, private notes, follow-ups, media library, request listing columns) and
-- the separate "link my browsing" permission for leads.
--
-- Additive: no table, column or row is removed. Two custom-request status values are renamed to the new plain
-- workflow (IN_REVIEW → UNDER_REVIEW, RESPONDED → CLARIFICATION); each renamed row gets a status-history entry first,
-- so the change is visible and reversible. CLOSED stays valid for older requests.
-- Back up before deploying (see docs/DATABASE_OPERATIONS.md: mysqldump --single-transaction --routines).

-- Project requests: the 4-step form's project name and domain as real columns (listing, search, filters) + follow-up date.
ALTER TABLE custom_requests
  ADD COLUMN project_name VARCHAR(200) NULL AFTER mobile,
  ADD COLUMN domain VARCHAR(64) NULL AFTER project_name,
  ADD COLUMN follow_up_on DATE NULL AFTER internal_notes,
  ADD INDEX ix_custom_requests_domain (domain, created_at);

UPDATE custom_requests
   SET domain = LEFT(JSON_UNQUOTE(JSON_EXTRACT(payload_json, '$.domain')), 64)
 WHERE domain IS NULL AND JSON_TYPE(JSON_EXTRACT(payload_json, '$.domain')) = 'STRING';

INSERT INTO enquiry_status_history (subject_type, subject_id, from_status, to_status, note, actor_username)
SELECT 'CUSTOM_REQUEST', id, status, CASE status WHEN 'IN_REVIEW' THEN 'UNDER_REVIEW' ELSE 'CLARIFICATION' END,
       'Status renamed for the new admin workflow (migration V6).', 'system'
  FROM custom_requests WHERE status IN ('IN_REVIEW', 'RESPONDED');
UPDATE custom_requests SET status = 'UNDER_REVIEW' WHERE status = 'IN_REVIEW';
UPDATE custom_requests SET status = 'CLARIFICATION' WHERE status = 'RESPONDED';

-- Leads: when to follow up on an enquiry.
ALTER TABLE project_interests ADD COLUMN follow_up_on DATE NULL AFTER internal_notes,
  ADD INDEX ix_project_interests_follow_up (follow_up_on);

-- Leads: browsing (project pages opened after unlocking) is linked to a person only with this separate permission.
-- Existing leads start without it, so nothing new is recorded about them until they opt in.
ALTER TABLE leads
  ADD COLUMN share_activity BOOLEAN NOT NULL DEFAULT FALSE AFTER consent_at,
  ADD COLUMN share_activity_at TIMESTAMP(6) NULL AFTER share_activity;

-- Private notes written by admins about a request, enquiry or lead (never shown to students).
CREATE TABLE admin_notes (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  subject_type VARCHAR(24) NOT NULL,
  subject_id BIGINT NOT NULL,
  body TEXT NOT NULL,
  author_username VARCHAR(80) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT chk_admin_notes_subject CHECK (subject_type IN ('CUSTOM_REQUEST','ENQUIRY','PROJECT_INTEREST')),
  INDEX ix_admin_notes_subject (subject_type, subject_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Dashboard notification center. Written in the same transaction as the event it describes.
CREATE TABLE admin_notifications (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(32) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message VARCHAR(500) NULL,
  link VARCHAR(255) NULL,
  read_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX ix_admin_notifications_unread (read_at, created_at),
  INDEX ix_admin_notifications_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Media library: public website images (project pictures, banners). Student uploads are NOT stored here.
CREATE TABLE media_assets (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  storage_key VARCHAR(64) NOT NULL,
  original_name VARCHAR(200) NOT NULL,
  media_type VARCHAR(40) NOT NULL,
  size_bytes BIGINT NOT NULL,
  width INT NULL,
  height INT NULL,
  alt_text VARCHAR(300) NULL,
  folder VARCHAR(60) NOT NULL DEFAULT 'General',
  sha256 CHAR(64) NOT NULL,
  uploaded_by VARCHAR(80) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_media_assets_key UNIQUE (storage_key),
  INDEX ix_media_assets_folder (folder, created_at),
  INDEX ix_media_assets_name (original_name),
  INDEX ix_media_assets_sha (sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
