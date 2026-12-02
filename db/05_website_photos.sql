-- =============================================================================
-- 05_website_photos.sql: lets staff keep a photo of a signed consent form.
--
-- WHAT: adds one column, consents.document_key, the storage key of a photo of the
-- signed form ("consent/<uuid>.jpg", in the same private storage as field photos:
-- the S3 bucket in production, ./uploads locally). Nothing else changes.
--
-- WHY: the admin Content page now lets staff upload photos for the public website.
-- When a photo shows people, staff record the consent (written or verbal). For
-- written consent they can attach a photo of the signed form, so the proof is kept
-- with the consent record. The form is never public: only signed-in Admins and
-- Editors can open it (routes/admin-photos.js).
--
-- WHERE: run ONCE on every database built from 01_schema.sql before this file existed:
-- the AWS database and each teammate's local copy.
--   psql -h <host> -U <user> -d <database> -v ON_ERROR_STOP=1 -f db/05_website_photos.sql
-- Safe to run again (IF NOT EXISTS). Until it runs, photo uploads still work, but
-- attaching a consent form shows "needs a one-time database update".
-- New databases built from the current 01_schema.sql already include this column.
-- =============================================================================
BEGIN;

ALTER TABLE consents ADD COLUMN IF NOT EXISTS document_key TEXT;

COMMIT;
