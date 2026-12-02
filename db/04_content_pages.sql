-- =============================================================================
-- 04_content_pages.sql: lets the admin Content page edit three more public pages.
--
-- WHAT: adds 'Our Work page', 'Impact map page' and 'Our businesses page' to the
-- page types content_items allows. Nothing else changes; no rows are added or removed.
--
-- WHY: the Content page stores each public page's edited text in content_items +
-- content_revisions. The original list of page types had no type for the Our Work
-- overview, the Impact Map or the Our Businesses directory, so those three pages
-- couldn't be saved. (The other pages already had a type.)
--
-- WHERE: run ONCE on every database that was built from 01_schema.sql before this
-- file existed: the AWS database and each teammate's local copy.
--   psql -h <host> -U <user> -d <database> -v ON_ERROR_STOP=1 -f db/04_content_pages.sql
-- Safe to run again: it replaces the rule with the same rule.
-- New databases built from the current 01_schema.sql already include this change.
-- =============================================================================
BEGIN;

ALTER TABLE content_items DROP CONSTRAINT IF EXISTS content_items_content_type_check;
ALTER TABLE content_items ADD CONSTRAINT content_items_content_type_check
    CHECK (content_type IN ('Homepage', 'About page', 'Pillar page', 'Business profile', 'Story',
                            'News update', 'Accountability page', 'Get involved page', 'Contact page',
                            'Our Work page', 'Impact map page', 'Our businesses page'));

COMMIT;
