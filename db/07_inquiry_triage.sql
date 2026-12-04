BEGIN;
-- Keep the original suggestion immutable and store the latest staff review alongside it.
ALTER TABLE ai_suggestions
  ADD COLUMN IF NOT EXISTS staff_review JSONB,
  ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(user_id),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
COMMIT;
