-- Reverses V9 only. Drops the three Node.js runtime tables; no business data lives in them
-- (signing everyone out and resetting rate-limit counters is the only effect).
-- Run manually, then delete the version 9 row from node_schema_migrations.
DROP TABLE IF EXISTS security_events;
DROP TABLE IF EXISTS rate_limit_hits;
DROP TABLE IF EXISTS admin_sessions;
