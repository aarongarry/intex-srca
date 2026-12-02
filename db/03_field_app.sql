-- =============================================================================
-- SRCA — field app additions  (run AFTER 01_schema.sql and 02_seed_sample.sql)
-- =============================================================================
-- Safe to run more than once (IF NOT EXISTS / ON CONFLICT everywhere), so teammates
-- who already have a database can just run this file. No data is deleted.
--
--   psql -d srca -f db/03_field_app.sql      (or open it in pgAdmin's Query Tool and run)
--
-- What it adds, and why:
--   1. project_metrics: which numbers each project collects, so a field worker at a WASH
--      project is asked for "stations completed", not "students supported". Projects with
--      no rows here fall back to sensible defaults for their pillar (routes/field.js).
--   2. consents.client_uuid: the phone gives each consent record an ID, so if a sync is
--      retried after a dropped connection the same person isn't recorded twice.
--   3. media.upload_complete: a photo's record arrives with the report; the image file
--      uploads afterwards (separately, so a weak signal can retry one photo at a time).
--      Until the file has arrived, the photo must not appear anywhere.
--   4. field_entries.gps_accuracy_m / location_source: how precise the GPS fix was, and
--      whether the phone had no fix and used the project's location instead. Reviewers
--      and the impact map can then tell a real GPS point from a fallback.
--   5. voice_notes: short recordings from field staff (any language), staff-only.
-- =============================================================================

BEGIN;

-- 1. Which metrics each project collects --------------------------------------
CREATE TABLE IF NOT EXISTS project_metrics (
    project_id      INTEGER  REFERENCES projects(project_id) ON DELETE CASCADE,
    metric_type_id  INTEGER  REFERENCES metric_types(metric_type_id) ON DELETE CASCADE,
    sort_order      SMALLINT NOT NULL DEFAULT 0,       -- order the questions appear on the phone
    PRIMARY KEY (project_id, metric_type_id)
);
CREATE INDEX IF NOT EXISTS idx_project_metrics_metric_type_id ON project_metrics (metric_type_id);

-- Mappings for the sample projects (skipped quietly for any project that doesn't exist).
INSERT INTO project_metrics (project_id, metric_type_id, sort_order)
SELECT p.project_id, m.metric_type_id, v.sort_order
FROM (VALUES
    ('school-fees',       'Students supported',      1),
    ('student-mentoring', 'People served',           1),
    ('wash-stations',     'WASH stations completed', 1),
    ('wash-stations',     'People with clean water', 2),
    ('home-repairs',      'Homes repaired',          1),
    ('home-repairs',      'People served',           2),
    ('food-support',      'Food support recipients', 1),
    ('cafe-shave-ice',    'Employees',               1),
    ('cafe-shave-ice',    'Hours worked',            2),
    ('cafe-shave-ice',    'Monthly revenue',         3),
    ('cafe-shave-ice',    'Monthly expenses',        4),
    ('farming-gardens',   'Employees',               1),
    ('farming-gardens',   'Hours worked',            2),
    ('farming-gardens',   'Monthly revenue',         3),
    ('farming-gardens',   'Monthly expenses',        4),
    ('her-project',       'Employees',               1),
    ('her-project',       'People served',           2)
) AS v(slug, metric, sort_order)
JOIN projects     p ON p.slug = v.slug
JOIN metric_types m ON m.metric_name = v.metric
ON CONFLICT (project_id, metric_type_id) DO NOTHING;

-- 2. Duplicate-proof consent records from the phone ---------------------------
ALTER TABLE consents ADD COLUMN IF NOT EXISTS client_uuid UUID;
CREATE UNIQUE INDEX IF NOT EXISTS consents_client_uuid_key ON consents (client_uuid);

-- 3. Photo upload status (existing photos count as uploaded) ------------------
ALTER TABLE media ADD COLUMN IF NOT EXISTS upload_complete BOOLEAN NOT NULL DEFAULT TRUE;

-- 4. GPS quality ----------------------------------------------------------------
ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS gps_accuracy_m NUMERIC(8,1);
ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS location_source VARCHAR(10) NOT NULL DEFAULT 'GPS';
DO $$ BEGIN
    ALTER TABLE field_entries ADD CONSTRAINT field_entries_location_source_check
        CHECK (location_source IN ('GPS', 'Project'));
EXCEPTION WHEN duplicate_object THEN NULL;  -- already added by an earlier run
END $$;

-- 5. Voice notes ------------------------------------------------------------------
-- Recorded on the phone in any language (Pijin, English, a local language), uploaded
-- like photos, and listened to by office staff, who can type a transcript/summary.
-- Never public: there is no public view of this table, and /media/voice/:id is staff-only.
-- If an AI service is ever used to transcribe, story voice notes must be excluded: they
-- name beneficiaries, and the brief forbids sending beneficiary information to AI.
CREATE TABLE IF NOT EXISTS voice_notes (
    voice_note_id     UUID         PRIMARY KEY,                  -- made on the phone
    entry_id          UUID         NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
    storage_key       TEXT         NOT NULL,
    mime_type         VARCHAR(30)  NOT NULL,
    duration_seconds  SMALLINT,
    file_bytes        INTEGER,
    upload_complete   BOOLEAN      NOT NULL DEFAULT FALSE,
    uploaded_by       INTEGER      NOT NULL REFERENCES users(user_id),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    transcript        TEXT,                                       -- typed by staff after listening
    transcribed_by    INTEGER      REFERENCES users(user_id),
    transcribed_at    TIMESTAMPTZ,
    CHECK (mime_type IN ('audio/webm', 'audio/ogg', 'audio/mp4')),
    CHECK (duration_seconds IS NULL OR duration_seconds BETWEEN 0 AND 600),
    CHECK ((transcribed_by IS NULL) = (transcribed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_voice_notes_entry_id ON voice_notes (entry_id);

-- 6. Public photos must also be fully uploaded ---------------------------------
-- Same rules as before (not withdrawn, approved entry, consent in order) plus
-- "the file has actually arrived". m.* now ends with upload_complete, which
-- CREATE OR REPLACE VIEW allows because it's a new column at the end.
CREATE OR REPLACE VIEW vw_public_media AS
SELECT m.*
FROM media m
LEFT JOIN field_entries fe ON fe.entry_id = m.entry_id
WHERE NOT m.is_withdrawn
  AND m.upload_complete
  AND (m.entry_id IS NULL OR fe.review_status = 'Approved')
  AND (
        NOT m.shows_people
        OR (
             EXISTS (SELECT 1 FROM media_consent mc WHERE mc.media_id = m.media_id)
             AND NOT EXISTS (SELECT 1 FROM media_consent mc
                             JOIN consents c ON c.consent_id = mc.consent_id
                             WHERE mc.media_id = m.media_id AND c.withdrawn_at IS NOT NULL)
           )
      );

COMMIT;
