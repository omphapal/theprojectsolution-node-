-- Read-only inspection of the existing database. Changes nothing.
-- mysql -u root -p --table < scripts/db/inspect.sql > inspect-output.txt
SELECT VERSION() AS mysql_version, @@character_set_server AS server_charset, @@collation_server AS server_collation;
SHOW DATABASES LIKE 'TheProjectSolution';
USE `TheProjectSolution`;
SELECT DATABASE() AS current_database;

-- Tables, engines, row estimates and collations
SELECT table_name, engine, table_rows, table_collation, create_time
FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name;

-- Which migration history does the schema have? flyway_schema_history (left by the former Spring Boot API) and/or
-- node_schema_migrations (the Node.js migrator). Neither, with tables present: read docs/MYSQL_MIGRATION_GUIDE.md first.
SELECT table_name AS migration_history_table FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name IN ('flyway_schema_history', 'node_schema_migrations');

-- Columns
SELECT table_name, column_name, column_type, is_nullable, column_key, column_default
FROM information_schema.columns WHERE table_schema = DATABASE() ORDER BY table_name, ordinal_position;

-- Primary keys, unique keys and other indexes
SELECT table_name, index_name, non_unique, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS columns
FROM information_schema.statistics WHERE table_schema = DATABASE() GROUP BY table_name, index_name, non_unique ORDER BY table_name, index_name;

-- Foreign keys
SELECT table_name, constraint_name, column_name, referenced_table_name, referenced_column_name
FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND referenced_table_name IS NOT NULL ORDER BY table_name;

-- Check constraints
SELECT tc.table_name, cc.constraint_name, cc.check_clause
FROM information_schema.check_constraints cc JOIN information_schema.table_constraints tc
  ON tc.constraint_schema = cc.constraint_schema AND tc.constraint_name = cc.constraint_name
WHERE cc.constraint_schema = DATABASE() ORDER BY tc.table_name;
