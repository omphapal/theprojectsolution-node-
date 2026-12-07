-- Additive only: records when each administrator last signed in, shown on the admin Users screen.
-- Existing rows keep NULL ("never signed in since this release"); nothing is rewritten or dropped.
ALTER TABLE admin_users ADD COLUMN last_login_at TIMESTAMP(6) NULL;
