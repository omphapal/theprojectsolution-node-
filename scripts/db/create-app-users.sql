-- Least-privilege accounts for The Project Solution. Run once as root on the database server:
--   mysql -u root -p < scripts/db/create-app-users.sql
-- BEFORE running, replace both CHANGE_ME passwords with long random values (e.g. `openssl rand -base64 32`)
-- and store them only in the server's environment / secret store. Never commit them.
--
-- tps_app      : the running application. Data access only — no DDL, no DROP, no GRANT.
-- tps_migrator : Flyway migrations only (set FLYWAY_USERNAME / FLYWAY_PASSWORD). The catalogue import needs only tps_app.
-- Both are restricted to the local host. Do not expose MySQL to the public internet.

CREATE DATABASE IF NOT EXISTS `TheProjectSolution` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE USER IF NOT EXISTS 'tps_app'@'localhost' IDENTIFIED BY 'CHANGE_ME_app_password';
CREATE USER IF NOT EXISTS 'tps_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME_app_password';
GRANT SELECT, INSERT, UPDATE, DELETE ON `TheProjectSolution`.* TO 'tps_app'@'localhost', 'tps_app'@'127.0.0.1';

CREATE USER IF NOT EXISTS 'tps_migrator'@'localhost' IDENTIFIED BY 'CHANGE_ME_migrator_password';
CREATE USER IF NOT EXISTS 'tps_migrator'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME_migrator_password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP, CREATE VIEW, SHOW VIEW
  ON `TheProjectSolution`.* TO 'tps_migrator'@'localhost', 'tps_migrator'@'127.0.0.1';
-- DROP is needed only by Flyway's own bookkeeping and V3's "DROP CHECK" on a constraint; no migration drops a table.

FLUSH PRIVILEGES;
SHOW GRANTS FOR 'tps_app'@'localhost';
SHOW GRANTS FOR 'tps_migrator'@'localhost';
