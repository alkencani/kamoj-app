CREATE TABLE IF NOT EXISTS user_app_state (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state_key text NOT NULL,
  state_value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, state_key)
);
