-- Visitor analytics v2: anonymous visitors, sessions, page views and events.
-- Additive only: the legacy analytics_events table and its rows are kept untouched.
-- Privacy: no IP addresses, no user-agent strings, no names/emails are stored. Visitor and
-- session keys are HMAC-SHA256 digests of random browser-generated IDs that only exist
-- after the visitor accepts analytics cookies.

CREATE TABLE visitors (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  visitor_key CHAR(64) NOT NULL,
  first_seen_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_seen_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  session_count INT NOT NULL DEFAULT 0,
  first_source VARCHAR(24) NULL,
  first_referrer_host VARCHAR(255) NULL,
  first_utm_campaign VARCHAR(120) NULL,
  CONSTRAINT uq_visitors_key UNIQUE (visitor_key),
  CONSTRAINT chk_visitors_sessions CHECK (session_count >= 0),
  INDEX ix_visitors_first_seen (first_seen_at),
  INDEX ix_visitors_last_seen (last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE visitor_sessions (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_key CHAR(64) NOT NULL,
  visitor_id BIGINT NOT NULL,
  started_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_seen_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  landing_path VARCHAR(512) NOT NULL,
  exit_path VARCHAR(512) NOT NULL,
  source VARCHAR(24) NOT NULL DEFAULT 'direct',
  referrer_host VARCHAR(255) NULL,
  utm_source VARCHAR(120) NULL,
  utm_medium VARCHAR(120) NULL,
  utm_campaign VARCHAR(120) NULL,
  device_type VARCHAR(16) NOT NULL DEFAULT 'unknown',
  browser VARCHAR(32) NOT NULL DEFAULT 'Other',
  os VARCHAR(32) NOT NULL DEFAULT 'Other',
  country CHAR(2) NULL,
  page_views INT NOT NULL DEFAULT 0,
  event_count INT NOT NULL DEFAULT 0,
  engaged_seconds INT NOT NULL DEFAULT 0,
  is_returning BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_visitor_sessions_key UNIQUE (session_key),
  CONSTRAINT fk_visitor_sessions_visitor FOREIGN KEY (visitor_id) REFERENCES visitors (id) ON DELETE CASCADE,
  CONSTRAINT chk_visitor_sessions_counts CHECK (page_views >= 0 AND event_count >= 0 AND engaged_seconds >= 0),
  CONSTRAINT chk_visitor_sessions_source CHECK (source IN ('direct','search','social','referral','campaign','email','internal')),
  CONSTRAINT chk_visitor_sessions_device CHECK (device_type IN ('desktop','mobile','tablet','unknown')),
  INDEX ix_visitor_sessions_started (started_at),
  INDEX ix_visitor_sessions_last_seen (last_seen_at),
  INDEX ix_visitor_sessions_visitor (visitor_id, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE page_views (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT NOT NULL,
  visitor_id BIGINT NOT NULL,
  path VARCHAR(512) NOT NULL,
  viewed_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  engaged_seconds INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_page_views_session FOREIGN KEY (session_id) REFERENCES visitor_sessions (id) ON DELETE CASCADE,
  CONSTRAINT fk_page_views_visitor FOREIGN KEY (visitor_id) REFERENCES visitors (id) ON DELETE CASCADE,
  CONSTRAINT chk_page_views_engaged CHECK (engaged_seconds >= 0),
  INDEX ix_page_views_viewed (viewed_at),
  INDEX ix_page_views_path_viewed (path(160), viewed_at),
  INDEX ix_page_views_session (session_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE visitor_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT NOT NULL,
  visitor_id BIGINT NOT NULL,
  event_name VARCHAR(48) NOT NULL,
  is_conversion BOOLEAN NOT NULL DEFAULT FALSE,
  path VARCHAR(512) NOT NULL,
  label VARCHAR(160) NULL,
  occurred_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_visitor_events_session FOREIGN KEY (session_id) REFERENCES visitor_sessions (id) ON DELETE CASCADE,
  CONSTRAINT fk_visitor_events_visitor FOREIGN KEY (visitor_id) REFERENCES visitors (id) ON DELETE CASCADE,
  INDEX ix_visitor_events_occurred (occurred_at, event_name),
  INDEX ix_visitor_events_conversion (is_conversion, occurred_at),
  INDEX ix_visitor_events_session (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
