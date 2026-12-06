-- V5: Customize My Project — one-page requests with an optional GitHub repository and private attachments.
--
-- Additive: no table, column or row is removed.
--  * custom_requests.email becomes optional (the one-page form asks only for name and WhatsApp number). Relaxing
--    NOT NULL never invalidates an existing row.
--  * New nullable columns: the submitted repository address, what our server could read about it, the generated
--    requirement summary, and a client submission key that makes a repeated submit return the first result.
--  * custom_request_files: one row per stored attachment, so files can be listed and downloaded by admins through an
--    authorised endpoint (they are never served publicly). files_json is kept as before for existing readers.

ALTER TABLE custom_requests
  MODIFY COLUMN email VARCHAR(254) NULL,
  ADD COLUMN github_url VARCHAR(300) NULL AFTER mobile,
  ADD COLUMN repository_json JSON NULL AFTER files_json,
  ADD COLUMN summary_json JSON NULL AFTER repository_json,
  ADD COLUMN submission_key VARCHAR(64) NULL AFTER reference_id,
  ADD CONSTRAINT uq_custom_requests_submission UNIQUE (submission_key);

CREATE TABLE custom_request_files (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  custom_request_id BIGINT NOT NULL,
  kind VARCHAR(16) NOT NULL,
  original_name VARCHAR(180) NOT NULL,
  media_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NULL,
  storage_key VARCHAR(80) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_custom_request_files_key UNIQUE (storage_key),
  CONSTRAINT chk_custom_request_files_kind CHECK (kind IN ('IMAGE','DOCUMENT')),
  CONSTRAINT chk_custom_request_files_size CHECK (size_bytes >= 0),
  CONSTRAINT fk_custom_request_files_request FOREIGN KEY (custom_request_id) REFERENCES custom_requests (id) ON DELETE CASCADE,
  INDEX ix_custom_request_files_request (custom_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Existing attachments (stored by the previous form) become listable and downloadable too.
INSERT INTO custom_request_files (custom_request_id, kind, original_name, media_type, size_bytes, storage_key)
SELECT r.id,
       CASE WHEN f.media_type LIKE 'image/%' THEN 'IMAGE' ELSE 'DOCUMENT' END,
       LEFT(COALESCE(f.name, 'reference'), 180), LEFT(f.media_type, 100), COALESCE(f.size_bytes, 0), f.storage_key
FROM custom_requests r,
     JSON_TABLE(r.files_json, '$[*]' COLUMNS (
       name VARCHAR(400) PATH '$.name',
       media_type VARCHAR(200) PATH '$.mediaType',
       size_bytes BIGINT PATH '$.sizeBytes',
       storage_key VARCHAR(80) PATH '$.storageKey')) f
WHERE f.storage_key IS NOT NULL AND f.media_type IS NOT NULL;
