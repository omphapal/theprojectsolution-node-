-- Google sign-in for administrators, with roles. Additive and non-destructive:
--  * existing accounts keep their passwords and become role ADMIN (nobody is made OWNER automatically;
--    the owner comes only from the ADMIN_OWNER_EMAIL setting);
--  * password_hash becomes optional, because Google-only accounts have no website password;
--  * "removing" an account sets removed_at, so its row and audit history are kept.
ALTER TABLE admin_users
  MODIFY password_hash VARCHAR(100) NULL,
  ADD COLUMN email VARCHAR(254) NULL,
  ADD COLUMN google_subject VARCHAR(255) NULL,
  ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'ADMIN',
  ADD COLUMN added_by VARCHAR(80) NULL,
  ADD COLUMN removed_at TIMESTAMP(6) NULL,
  ADD CONSTRAINT uq_admin_users_email UNIQUE (email),
  ADD CONSTRAINT uq_admin_users_google_subject UNIQUE (google_subject),
  ADD CONSTRAINT ck_admin_users_role CHECK (role IN ('OWNER', 'ADMIN', 'DEVELOPER'));
