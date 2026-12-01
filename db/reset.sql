-- =============================================================================
-- SRCA — LOCAL RESET  (development only)
-- =============================================================================
-- Deletes EVERY table, view and row in the srca database's public schema so
-- you can rebuild from scratch:
--   psql -d srca -f db/reset.sql
--   psql -d srca -f db/01_schema.sql
--   psql -d srca -f db/02_seed_sample.sql
--
-- !! NEVER run this against the AWS (RDS/Aurora) database once real SRCA data
-- !! is in it. There is no undo.
-- =============================================================================

DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
-- Restore the default permissions a fresh public schema has.
GRANT ALL ON SCHEMA public TO PUBLIC;
