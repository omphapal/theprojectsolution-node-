-- V9 (Node.js backend): runtime state that the Spring Boot API kept in JVM memory.
--
-- Additive only: three new tables, nothing existing is altered, renamed or dropped.
-- Why: Hostinger runs the app as a managed Node.js process that is stopped when idle, restarted on deploy, and run
-- as separate processes for theprojectsolution.in and www.theprojectsolution.in. Memory is therefore not a safe place
-- for sign-in sessions, rate-limit counters or the security log, so they move to MySQL.
-- Reverse with V9__node_runtime_state.down.sql (drops only these three tables).

-- Admin sign-in sessions (replaces the servlet HttpSession / JSESSIONID). Only a SHA-256 of the random cookie value
-- is stored. username is NULL while a Google sign-in is in progress (state/nonce/PKCE verifier live in data_json).
CREATE TABLE admin_sessions (
  id_hash CHAR(64) NOT NULL PRIMARY KEY,
  username VARCHAR(80) NULL,
  data_json JSON NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_seen_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX ix_admin_sessions_last_seen (last_seen_at),
  INDEX ix_admin_sessions_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Fixed-window rate-limit counters, shared by every process. client is an IP literal (never stored longer than the
-- window plus one hour; swept automatically).
CREATE TABLE rate_limit_hits (
  rule VARCHAR(32) NOT NULL,
  client VARCHAR(64) NOT NULL,
  window_start BIGINT NOT NULL,
  hits INT NOT NULL DEFAULT 0,
  PRIMARY KEY (rule, client, window_start),
  INDEX ix_rate_limit_window (window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Requests refused by a rate limit, kept 24 hours for the admin Security page. Only the client's network
-- (IPv4 /24, IPv6 /48) is stored, never the full address.
CREATE TABLE security_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  occurred_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  rule VARCHAR(32) NOT NULL,
  path VARCHAR(120) NOT NULL,
  network VARCHAR(64) NOT NULL,
  INDEX ix_security_events_occurred (occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
