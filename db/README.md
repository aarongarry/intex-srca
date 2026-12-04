# SRCA database (`db/`)

| File | What it does | Where to run it |
|---|---|---|
| `01_schema.sql` | Creates all 33 tables, constraints, indexes and 9 views, plus confirmed reference data (roles, pillars, support types, metric types, provinces, SRCA's contact details, founders, 2 confirmed accounts). | Everywhere (local + AWS) |
| `02_seed_sample.sql` | Sample/demo data: 5 staff logins, CRM accounts/contacts/inquiries, projects, SRCA's real baseline totals, sample field entries, published pages. | Local + demo. **Remove the demo users before real handoff.** |
| `03_field_app.sql` | Adds project metrics, voice notes, and offline-field upload metadata. | Everywhere (local + AWS) |
| `04_content_pages.sql` | Lets the admin Content page edit the Our Work, Impact Map and Our Businesses pages (adds 3 page types). Safe to re-run. | **Once** on any database built before it existed (AWS + local copies) |
| `04_university_board.sql` | Adds university projects, applications and milestones. Apply after the base schema and before deploying the board. | Everywhere (local + AWS) |
| `05_website_photos.sql` | Lets staff attach a photo of a signed consent form when they upload a website photo (adds `consents.document_key`). Safe to re-run. | **Once** on any database built before it existed (AWS + local copies) |
| `07_inquiry_triage.sql` | Adds staff review fields to the existing Gemini suggestion table. Apply before deploying inquiry triage. Safe to re-run. | Existing local and AWS databases |
| `06_inquiry_follow_up.sql` | Adds inquiry-level assignment, status, notes and inbox views. Run before starting the updated admin app. Safe to re-run. | Everywhere (local + AWS) |
| `07_students_food_add_up.sql` | Students supported and food support recipients now ADD UP (each approved report adds its new people) instead of the newest report replacing the total. Safe to re-run. | **Once** on any database built before it existed (AWS + local copies) |
| `08_optional_contact_organization.sql` | Makes the organization optional for CRM contacts and keeps their inquiries visible. Run after `06_inquiry_follow_up.sql` and before deploying the updated CRM. Safe to re-run. | Existing local and AWS databases |
| `reset.sql` | Drops everything so you can rebuild. | **Local only. Never on AWS.** |

## Setup / rebuild (local)

```bash
# first time only
createdb -U postgres srca

# rebuild any time the schema changes
psql -U postgres -d srca -f db/reset.sql
psql -U postgres -d srca -f db/01_schema.sql
psql -U postgres -d srca -f db/02_seed_sample.sql
psql -U postgres -d srca -f db/03_field_app.sql
psql -U postgres -d srca -v ON_ERROR_STOP=1 -f db/04_university_board.sql
psql -U postgres -d srca -v ON_ERROR_STOP=1 -f db/05_website_photos.sql
psql -U postgres -d srca -v ON_ERROR_STOP=1 -f db/06_inquiry_follow_up.sql
psql -U postgres -d srca -v ON_ERROR_STOP=1 -f db/07_inquiry_triage.sql
```
(Or open each file in pgAdmin's Query Tool on the `srca` database and run it, in that order.)

**Demo logins:** `ana.talo@example.org` (Admin), `ben.mara@example.org` (Editor), `grace.pita@example.org` (Viewer), `lia.koa@example.org` / `peter.sau@example.org` (Field Staff). Password for all: `SrcaDemo2026!`

For the IS 402 submission, combine the app's schema, field upgrades, and university tables in dependency order. The sample seed is for a disposable grading or demo database.

```sh
cat db/01_schema.sql db/02_seed_sample.sql db/03_field_app.sql db/04_content_pages.sql db/04_university_board.sql db/05_website_photos.sql db/06_inquiry_follow_up.sql > SRCA_setup.sql
psql -X -v ON_ERROR_STOP=1 -d srca_grading -f SRCA_setup.sql
```

Create an empty grading database before running the combined script. Use the same schema for the ERD and normalization workbook.

---

## What changed from the first version (`SR_C_setup.sql`)

### Removed
- **All `*_ref` columns** (`account_ref`, `inquiry_ref`, `note_ref`, `community_ref`, `project_ref`, `entry_ref`, `media_ref`, `consent_ref`, `document_ref`, `audit_ref`, `suggestion_ref`, `override_ref`, `revision_ref`). They were natural keys from the normalization step; once surrogate IDs exist they just force the app to invent a unique string on every insert.
- `users.auth_provider_ref` (we're doing our own login).
- `inquiries.first_responded_at`: now calculated from `inquiry_replies` in `vw_inquiry_overview` (3NF).

### Added: tables
- `inquiry_replies`: staff replies + the AI draft they started from, and the auto-reply. Drives "first response" and the 5-business-day flag.
- `project_funding`: which funder supports which project.
- `fund_allocations`: monthly "where the money goes" (matches SRCA's monthly cash reports).
- `leaders`: founders / board / committee / leadership for About.
- `organization_info`: one row with SRCA's legal status, address, phones, email.

### Added: columns
- `users`: `password_hash` (bcrypt), `mfa_secret`, `is_public_contact`, `public_title` (named contact person), `last_login_at`.
- `inquiries`: `is_spam`, `submitter_ip_hash` (rate limiting).
- `pillars.slug`, `projects.slug`, `projects.created_at`: for public URLs.
- `media`: `project_id`, `thumbnail_key`, `shows_people`, `file_bytes`, `width_px`, `height_px`, `uploaded_by`, and withdrawal columns (`is_withdrawn`, `withdrawn_at`, `withdrawn_by`, `withdrawal_reason`).
- `content_items`: withdrawal columns. `content_revisions`: `summary`, `hero_media_id`, new status `Submitted`.
- `field_entries.synced_at`; `field_entry_revisions`: `revision_id` (UUID PK), `proposed_payload` (JSONB with the whole competing version), `resolved_by`, `resolved_at`.
- `consents`: `consent_method`, `recorded_by`.
- `accounts`: `logo_storage_key`, `updated_at`. `contacts.newsletter_opt_in`. `metric_types.description`. `ai_suggestions.model_name`. `audit_logs.ip_address`.

### Changed
- `media.entry_id` is now **nullable** (admin-uploaded photos for business profiles, pages, leaders).
- `audit_logs.user_id` nullable (public/system actions); `audit_logs.details` is now **JSONB**.
- `documents.report_year` nullable (bylaws have no year); `document_type` now has a CHECK list.
- `metric_types.aggregation_method` is now `'Sum'` or `'Latest'` (`'Period total'` was ambiguous). See comments in the schema.
- New CHECK lists: `field_entries.entry_type` (adds `'Baseline'` for historical totals), `accounts.account_type`, `consents.consent_method` / `consent_scope`, `content_items.content_type`, `ai_suggestions.suggested_type` / `likely_value`.
- New form rules in the DB: `giving_range` only for Donor/Funder; `university_program` only for University.
- `ON DELETE CASCADE` added down ownership chains (account → contacts → inquiries → pillars/support/replies/AI) so "CRUD on all tables" deletes work. Users are never hard-deleted: set `is_active = FALSE`.
- Provinces: all 9 + Honiara.

### Views (read these from the app instead of writing the math in JavaScript)
| View | Use it for |
|---|---|
| `vw_inquiry_overview` | CRM inquiry list: contact, account, status, owner, `first_responded_at`, `business_days_waiting`, `is_overdue` |
| `vw_staff_dashboard` | One row of counts for the staff home page (IS 403 metric) |
| `vw_approved_metrics` | Base for all public numbers (approved entries on public projects only) |
| `vw_public_impact_metrics` | Home page headline results with `as_of_date` |
| `vw_public_metrics_by_pillar` | Pillar page results |
| `vw_public_impact_map` | Impact map pins |
| `vw_business_performance` | Business profiles: employees, latest revenue/expenses, % of target |
| `vw_public_media` | Only photos that are approved, not withdrawn, and consented |
| `vw_published_content` | The live version of each page/story |

## Rules the app code must follow
1. **Passwords**: hash with `bcrypt`/`bcryptjs` (cost 10+). Never store or log plain text.
2. **Repeat submitters**: match on `LOWER(email)`. If the contact exists, add a new inquiry to it; don't create a new contact.
3. **Offline sync**: the phone generates `entry_id` / `media_id` (UUID v4) and resends the same ID on retry. Insert with `ON CONFLICT (entry_id) DO NOTHING`. If the phone's `version_number` is older than the server's, save its data to `field_entry_revisions` instead of overwriting.
4. **Publishing**: in one transaction, set the old `Published` revision to `Archived`, then publish the new one (the DB allows only one published version per item).
5. **Public pages read views only** (`vw_public_*`, `vw_published_content`, `vw_business_performance`), so unapproved, withdrawn or unconsented data can't leak.
6. **AI**: send only inquiry text. Never send `consents` or anything with beneficiary names. Log every staff change to a suggestion in `ai_overrides`.
7. **Audit**: write an `audit_logs` row for every create/update/delete, export, publish, approval and login.
8. **Before handoff**: deactivate the five demo users and create real staff accounts.

## Still to do (outside the SQL)
- Update the ERD and the Excel normalization workbook to match this version (table/column names above).
- Include the university project board and offline-field additions when updating the ERD and normalization workbook.


---

## `03_field_app.sql`: field app additions (Dec 1)

**Already have a database? Just run this one file** (pgAdmin Query Tool or `psql -d srca -f db/03_field_app.sql`).
It only adds things and can be run more than once safely.

| Change | Why |
|---|---|
| New table `project_metrics` (project ↔ metric type, with `sort_order`) | Which numbers the phone asks for at each project. Projects with no rows get defaults for their pillar (see `routes/field.js`). |
| New table `voice_notes` | Voice notes recorded in the field app (any language: Pijin, English, local). Staff-only, never public; staff can type a `transcript`. |
| `consents.client_uuid` (unique) | The phone gives each consent an ID, so a resent report never records a person twice. |
| `media.upload_complete` | A photo's record arrives with the report; the file uploads afterwards. Until it arrives the photo can't appear anywhere. |
| `field_entries.gps_accuracy_m`, `location_source` (`GPS`/`Project`) | How precise the GPS fix was, or whether the phone had no fix and the project's location was used. |
| `vw_public_media` now also requires `upload_complete` | Half-uploaded photos never show publicly. |

Photo and voice files are stored in `uploads/` (git-ignored, never committed) and served by
`/media/:id` (consent and review checked) and `/media/voice/:id` (staff only).
