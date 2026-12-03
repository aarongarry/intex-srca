-- =============================================================================
-- 07_students_food_add_up.sql: students supported and food support recipients add up.
--
-- WHAT: switches two metrics from 'Latest' (the newest approved report REPLACES the total)
-- to 'Sum' (every approved report is ADDED to the total). Nothing else changes; no rows
-- are added or removed.
--
-- WHY: field workers report what they saw. With 'Latest', an approved visit saying "1
-- student" replaced SR&C's total of 977 on the public site. With 'Sum', the 977 baseline
-- report stays and each approved report adds its NEW students or people on top (977 + 1 =
-- 978). The field app now asks for "new since the last report" for these two
-- (public/field/js/screens/new.js), and reviewers check that before approving.
--
-- NOT CHANGED: Employees, Monthly revenue and Monthly expenses stay 'Latest'. They're a
-- business's figures for one month, so adding them up month after month would be wrong.
--
-- WHERE: run ONCE on every database built before this file existed: the AWS database and
-- each teammate's local copy.
--   psql -h <host> -U <user> -d <database> -v ON_ERROR_STOP=1 -f db/07_students_food_add_up.sql
-- Safe to run again: it sets the same values. New databases built from the current
-- 01_schema.sql already include this.
--
-- The public totals are views (vw_public_metrics_by_pillar), so the home page and pillar
-- pages show the new totals on their next load. No restart needed.
-- =============================================================================
BEGIN;

UPDATE metric_types
SET aggregation_method = 'Sum',
    description = 'Children and youth whose school fees SRCA covers. Each approved report adds the NEW students since the last report.'
WHERE metric_name = 'Students supported';

UPDATE metric_types
SET aggregation_method = 'Sum',
    description = 'Widows and single mothers receiving food support. Each approved report adds the NEW people since the last report.'
WHERE metric_name = 'Food support recipients';

COMMIT;
