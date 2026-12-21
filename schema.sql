-- Run once on the chosen Neon branch before deploying.
CREATE TABLE IF NOT EXISTS portfolio_entries (
  id text PRIMARY KEY,
  document jsonb NOT NULL,
  position bigserial NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS portfolio_singleton_sections
  ON portfolio_entries ((document->>'section'))
  WHERE document->>'section' IN ('profile', 'contact');
