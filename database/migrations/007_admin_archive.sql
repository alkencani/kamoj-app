CREATE TABLE IF NOT EXISTS admin_archived (
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entity_type, entity_id)
);
