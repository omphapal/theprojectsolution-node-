-- V4: one short form unlocks the whole catalogue.
--
-- Additive only: no table, column or row is removed.
--  * project_interests.kind gains 'CATALOGUE' (an unlock from a domain or catalogue list, not tied to one project).
--    MySQL cannot widen a CHECK in place, so the constraint is dropped and re-created with the extra value;
--    every existing row ('PROJECT' / 'CUSTOM') satisfies the new constraint.
--  * project_views records which projects a lead opened after unlocking, so admins can see real interest.
--    One row per lead and project (a counter, not a click log); it is deleted with the lead.

ALTER TABLE project_interests DROP CHECK chk_project_interests_kind;
ALTER TABLE project_interests ADD CONSTRAINT chk_project_interests_kind CHECK (kind IN ('PROJECT','CUSTOM','CATALOGUE'));

CREATE TABLE project_views (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT NOT NULL,
  project_id BIGINT NOT NULL,
  view_count INT NOT NULL DEFAULT 1,
  first_viewed_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_viewed_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_project_views_lead_project UNIQUE (lead_id, project_id),
  CONSTRAINT fk_project_views_lead FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE,
  CONSTRAINT fk_project_views_project FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
  INDEX ix_project_views_project (project_id, last_viewed_at),
  INDEX ix_project_views_recent (last_viewed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
