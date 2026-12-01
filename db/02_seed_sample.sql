-- =============================================================================
-- SRCA — SAMPLE / DEMO DATA
-- =============================================================================
-- Run AFTER 01_schema.sql. For local development and the INTEX demo only.
--
-- What's real vs. sample:
--   REAL (from SRCA's own materials): the baseline totals (977 students,
--     105 WASH stations, 450 people with clean water, 65 food-support
--     recipients), project names, the two business pilots and their status,
--     the Lindley Family / Church / Orchard Charities / World Vision relationships.
--   SAMPLE (placeholders, allowed per the client's Slack answer): every staff
--     user, every contact and inquiry, all sample field entries marked
--     "SAMPLE" in their notes, business revenue figures, fund allocations,
--     and project coordinates (approximate town locations).
--
-- Demo logins (all five users):  password = SrcaDemo2026!
--   ana.talo@example.org   Admin
--   ben.mara@example.org   Editor
--   grace.pita@example.org Viewer
--   lia.koa@example.org    Field Staff
--   peter.sau@example.org  Field Staff
-- !! Before handing the live site to SRCA, deactivate or delete these users
-- !! (UPDATE users SET is_active = FALSE ...) and create real staff accounts.
--
-- IDs are never hard-coded: rows are looked up by email / name / slug, so this
-- file works no matter what numbers the identity columns hand out.
-- Dates are relative to "now" so the overdue-inquiry flag always has examples.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Staff users (bcrypt hash of SrcaDemo2026!, cost 10 — works with bcrypt and bcryptjs)
-- -----------------------------------------------------------------------------
INSERT INTO users (staff_email, first_name, last_name, role_id, password_hash, is_public_contact, public_title)
SELECT v.email, v.first_name, v.last_name, r.role_id,
       '$2b$10$/3gr7XsZGEP/234YKr4TQ.PLnYic7tXOYTlEsDIAstFXPvH988trC',
       v.is_public_contact, v.public_title
FROM (VALUES
    ('ana.talo@example.org',   'Ana',   'Talo', 'Admin',       TRUE,  'Partnerships Lead'),
    ('ben.mara@example.org',   'Ben',   'Mara', 'Editor',      TRUE,  'Communications Coordinator'),
    ('grace.pita@example.org', 'Grace', 'Pita', 'Viewer',      FALSE, NULL),
    ('lia.koa@example.org',    'Lia',   'Koa',  'Field Staff', FALSE, NULL),
    ('peter.sau@example.org',  'Peter', 'Sau',  'Field Staff', FALSE, NULL)
) AS v(email, first_name, last_name, role_name, is_public_contact, public_title)
JOIN roles r ON r.role_name = v.role_name;

-- -----------------------------------------------------------------------------
-- Places (approximate town coordinates are used for project pins below)
-- -----------------------------------------------------------------------------
INSERT INTO communities (community_name, province_id)
SELECT v.community, p.province_id
FROM (VALUES
    ('Honiara',  'Honiara'),
    ('Tenaru',   'Guadalcanal'),
    ('Auki',     'Malaita'),
    ('Kirakira', 'Makira-Ulawa')
) AS v(community, province)
JOIN provinces p ON p.province_name = v.province;

-- -----------------------------------------------------------------------------
-- Projects (names from the SRCA presentation; coordinates approximate)
-- -----------------------------------------------------------------------------
INSERT INTO projects (project_name, slug, pillar_id, community_id, latitude, longitude,
                      description, start_date, status, is_public)
SELECT v.name, v.slug, pl.pillar_id, c.community_id, v.lat, v.lng, v.descr, v.start_date::date, v.status, v.is_public
FROM (VALUES
    ('School Fees & Essentials', 'school-fees', 'Education', 'Honiara', -9.4319, 159.9556,
     'School fees from nursery through Form 7, plus uniforms, books and supplies for families with no income.',
     '2025-01-01', 'Active', TRUE),
    ('Student Mentoring', 'student-mentoring', 'Education', 'Auki', -8.7676, 160.7034,
     'Mentoring that encourages both academic and spiritual growth.',
     '2025-01-01', 'Active', TRUE),
    ('WASH Stations', 'wash-stations', 'Basic Human Needs', 'Tenaru', -9.4250, 160.0500,
     'Water tank, toilet, shower and sink built at members'' homes.',
     '2025-01-01', 'Active', TRUE),
    ('Home Repairs', 'home-repairs', 'Basic Human Needs', 'Auki', -8.7700, 160.7000,
     'Repairing and reinforcing homes for widows, the elderly and single parents.',
     '2025-01-01', 'Active', TRUE),
    ('Food Support', 'food-support', 'Basic Human Needs', 'Honiara', -9.4350, 159.9700,
     'Food for widows and single mothers with no way to earn a living and no family to help.',
     '2025-01-01', 'Active', TRUE),
    ('Café & Shave Ice Pilot', 'cafe-shave-ice', 'Job Creation', 'Honiara', -9.4290, 159.9620,
     'Six-month pilot led by the SRCA women''s team. Location (e.g. Pematina Plaza or the port) still being chosen.',
     '2026-12-01', 'Planned', TRUE),
    ('Farming & Gardens Pilot', 'farming-gardens', 'Job Creation', 'Tenaru', -9.4300, 160.0600,
     'Six-month pilot raising chickens, pigs and crops to sell in local markets.',
     '2026-12-01', 'Planned', TRUE),
    ('HER Project (possible pilot)', 'her-project', 'Job Creation', 'Kirakira', -10.4544, 161.9200,
     'Possible pilot with World Vision: women make and sell reusable sanitary pads, paired with menstrual health education.',
     '2027-01-01', 'Planned', FALSE)
) AS v(name, slug, pillar, community, lat, lng, descr, start_date, status, is_public)
JOIN pillars     pl ON pl.pillar_name   = v.pillar
JOIN communities c  ON c.community_name = v.community;

-- Business details for the two pilots. Revenue targets are PLACEHOLDERS.
INSERT INTO businesses (project_id, business_model, sustainability_goal, target_monthly_revenue, currency_code)
SELECT p.project_id, v.model, v.goal, v.target, 'SBD'
FROM (VALUES
    ('cafe-shave-ice',  'Café and shave ice shop staffed by community members who learn to hold a job first.',
     'Cover rent, wages and supplies from sales by the end of the 6-month pilot.', 15000.00),
    ('farming-gardens', 'Poultry, pigs and crops sold at local markets; poultry demand is high.',
     'Cover feed, stock and wages from market sales by the end of the 6-month pilot.', 10000.00)
) AS v(slug, model, goal, target)
JOIN projects p ON p.slug = v.slug;

-- -----------------------------------------------------------------------------
-- CRM: accounts, contacts, inquiries
-- -----------------------------------------------------------------------------

-- Real organizations (relationship confirmed; contacts unknown, so none added).
INSERT INTO accounts (account_name, account_type, status, owner_user_id, website, country, is_public_partner)
VALUES
    ('Orchard Charities', 'Foundation', 'Partner/Donor',
     (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org'), NULL, 'United States', FALSE),
    ('World Vision Solomon Islands', 'Nonprofit', 'In conversation',
     (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org'), 'https://www.wvi.org', 'Solomon Islands', FALSE);

-- Fictional accounts for the demo.
INSERT INTO accounts (account_name, account_type, status, owner_user_id, website, country, created_at)
SELECT v.name, v.type, v.status, u.user_id, v.website, v.country, CURRENT_TIMESTAMP - v.age
FROM (VALUES
    ('Jane Carter',                'Individual', 'New',             NULL,                   NULL,                         'United States', INTERVAL '1 day'),
    ('Harbor Light Foundation',    'Foundation', 'In conversation', 'ana.talo@example.org', 'https://example.org/harbor', 'United States', INTERVAL '20 days'),
    ('Sample State University',    'University', 'Contacted',       'ben.mara@example.org', 'https://example.edu',        'United States', INTERVAL '12 days'),
    ('Pacific Coast Builders',     'Business',   'New',             'ben.mara@example.org', NULL,                         'Australia',     INTERVAL '9 days'),
    ('M. Ramos',                   'Individual', 'Closed',          NULL,                   NULL,                         'Other',         INTERVAL '3 days')
) AS v(name, type, status, owner_email, website, country, age)
LEFT JOIN users u ON u.staff_email = v.owner_email;

INSERT INTO contacts (email, account_id, first_name, last_name, phone, job_title, country, state_region, newsletter_opt_in)
SELECT v.email, a.account_id, v.first_name, v.last_name, v.phone, v.title, v.country, v.state, v.newsletter
FROM (VALUES
    ('jane.carter@example.com',  'Jane Carter',             'Jane',  'Carter', '555-0100', NULL,                   'United States', 'Utah',       TRUE),
    ('d.hale@example.org',       'Harbor Light Foundation', 'David', 'Hale',   '555-0101', 'Program Officer',      'United States', 'California', FALSE),
    ('r.nguyen@example.org',     'Harbor Light Foundation', 'Rosa',  'Nguyen', NULL,       'Grants Manager',       'United States', 'California', FALSE),
    ('prof.kim@example.edu',     'Sample State University', 'Daniel','Kim',    NULL,       'Professor, Engineering','United States', 'Utah',      FALSE),
    ('ops@example.com.au',       'Pacific Coast Builders',  'Liam',  'Walsh',  NULL,       'Operations Manager',   'Australia',     'Queensland', FALSE),
    ('winbig@example.net',       'M. Ramos',                'M.',    'Ramos',  NULL,       NULL,                   'Other',         NULL,         FALSE)
) AS v(email, account, first_name, last_name, phone, title, country, state, newsletter)
JOIN accounts a ON a.account_name = v.account;

-- Inquiries. Ages are chosen so the CRM shows a mix of new, answered and
-- OVERDUE (no staff reply after 5 business days) items.
INSERT INTO inquiries (contact_id, inquiry_type, message, giving_range, university_program,
                       source_page, contact_consent, newsletter_opt_in, consent_at, submitted_at, is_spam)
SELECT c.contact_id, v.type, v.msg, v.giving, v.program, v.page, TRUE, v.newsletter,
       CURRENT_TIMESTAMP - v.age, CURRENT_TIMESTAMP - v.age, v.spam
FROM (VALUES
    ('jane.carter@example.com', 'Donor',
     'I saw the WASH station results and would like to sponsor a station for a family. How does that work?',
     '$500–$1,000', NULL, '/get-involved/donors', TRUE, INTERVAL '1 day', FALSE),
    ('d.hale@example.org', 'Funder',
     'Our foundation funds clean water and education in the Pacific. Could we see your governance documents and annual report?',
     '$25,000+', NULL, '/get-involved/donors', FALSE, INTERVAL '20 days', FALSE),
    ('d.hale@example.org', 'Funder',
     'Following up: we would also like to understand how the business pilots will reach self-sufficiency.',
     '$25,000+', NULL, '/our-work/job-creation', FALSE, INTERVAL '6 days', FALSE),
    ('prof.kim@example.edu', 'University',
     'Our senior engineering capstone could design low-cost rainwater filtration for the WASH stations.',
     NULL, 'Civil Engineering Capstone', '/get-involved/universities', FALSE, INTERVAL '12 days', FALSE),
    ('ops@example.com.au', 'Business',
     'We are a construction firm in Brisbane and could donate materials and expertise for cyclone-resistant home repairs.',
     NULL, NULL, '/get-involved/businesses', FALSE, INTERVAL '9 days', FALSE),
    ('winbig@example.net', 'Other',
     'Congratulations!!! Click here to claim your prize www.example.net/win',
     NULL, NULL, '/contact', FALSE, INTERVAL '3 days', TRUE)
) AS v(email, type, msg, giving, program, page, newsletter, age, spam)
JOIN contacts c ON c.email = v.email;

-- Pillars and support types for each inquiry (the form's multi-selects).
INSERT INTO inquiry_pillars (inquiry_id, pillar_id)
SELECT i.inquiry_id, p.pillar_id
FROM (VALUES
    ('I saw the WASH station%',     'Basic Human Needs'),
    ('Our foundation funds%',       'Basic Human Needs'),
    ('Our foundation funds%',       'Education'),
    ('Following up%',               'Job Creation'),
    ('Our senior engineering%',     'Basic Human Needs'),
    ('We are a construction firm%', 'Basic Human Needs'),
    ('Congratulations%',            'Education')
) AS v(msg, pillar)
JOIN inquiries i ON i.message LIKE v.msg
JOIN pillars   p ON p.pillar_name = v.pillar;

INSERT INTO inquiry_support_types (inquiry_id, support_type_id)
SELECT i.inquiry_id, s.support_type_id
FROM (VALUES
    ('I saw the WASH station%',     'Funding'),
    ('Our foundation funds%',       'Funding'),
    ('Following up%',               'Funding'),
    ('Our senior engineering%',     'Student Projects'),
    ('Our senior engineering%',     'Expertise'),
    ('We are a construction firm%', 'In-kind'),
    ('We are a construction firm%', 'Expertise'),
    ('Congratulations%',            'Funding')
) AS v(msg, support)
JOIN inquiries     i ON i.message LIKE v.msg
JOIN support_types s ON s.support_name = v.support;

-- Automatic "we received your message" email for every non-spam inquiry
-- (doesn't count as a staff response).
INSERT INTO inquiry_replies (inquiry_id, is_auto_reply, body, created_at, sent_at)
SELECT inquiry_id, TRUE,
       'Thank you for contacting Solomon Rise & Care. A member of our team will reply within 5 business days.',
       submitted_at, submitted_at
FROM inquiries WHERE NOT is_spam;

-- Staff replies: the foundation's first inquiry and the university were
-- answered; the AI drafted the foundation reply and Ana edited it.
INSERT INTO inquiry_replies (inquiry_id, ai_draft, body, created_by, created_at, sent_by, sent_at)
SELECT i.inquiry_id, v.draft, v.body, u.user_id,
       i.submitted_at + v.after, u.user_id, i.submitted_at + v.after
FROM (VALUES
    ('Our foundation funds%', 'ana.talo@example.org',
     'Hello David, thank you for reaching out. Our governance documents are attached.',
     'Hi David, thank you for reaching out! I''ve attached our trust registration and governance documents. Our first annual report will be published in early 2027. Would you be open to a call next week?',
     INTERVAL '2 days'),
    ('Our senior engineering%', 'ben.mara@example.org',
     NULL,
     'Hi Professor Kim, this sounds like a great fit for our WASH work. Could you share your semester timeline and team size?',
     INTERVAL '1 day')
) AS v(msg, email, draft, body, after)
JOIN inquiries i ON i.message LIKE v.msg
JOIN users     u ON u.staff_email = v.email;

-- A reply drafted by AI that hasn't been reviewed or sent yet.
INSERT INTO inquiry_replies (inquiry_id, ai_draft, body, created_by)
SELECT i.inquiry_id,
       'Dear Jane, thank you for your interest in sponsoring a WASH station...',
       'Dear Jane, thank you for your interest in sponsoring a WASH station...',
       (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org')
FROM inquiries i WHERE i.message LIKE 'I saw the WASH station%';

INSERT INTO account_notes (account_id, user_id, note_text, created_at)
SELECT a.account_id, u.user_id, v.note, CURRENT_TIMESTAMP - v.age
FROM (VALUES
    ('Harbor Light Foundation', 'ana.talo@example.org', 'Call scheduled with David. They fund 2-year grants; next cycle opens in March.', INTERVAL '15 days'),
    ('Harbor Light Foundation', 'ana.talo@example.org', 'Added Rosa Nguyen (grants manager) as a second contact.', INTERVAL '14 days'),
    ('Sample State University', 'ben.mara@example.org', 'Capstone teams form in January; needs a project brief by Dec 20.', INTERVAL '10 days'),
    ('World Vision Solomon Islands', 'ana.talo@example.org', 'Discussing HER Project pilot in Makira Province.', INTERVAL '5 days')
) AS v(account, email, note, age)
JOIN accounts a ON a.account_name = v.account
JOIN users    u ON u.staff_email  = v.email;

-- AI triage example, including one staff override (the accuracy log).
INSERT INTO ai_suggestions (inquiry_id, model_name, suggested_type, suggested_owner_id, suggested_pillar_id, likely_value, spam_flag)
SELECT i.inquiry_id, 'sample-model', v.type, u.user_id, p.pillar_id, v.value, v.spam
FROM (VALUES
    ('I saw the WASH station%',     'Donor',    'ana.talo@example.org', 'Basic Human Needs', 'Medium', FALSE),
    ('We are a construction firm%', 'Business', 'ana.talo@example.org', 'Basic Human Needs', 'Medium', FALSE),
    ('Congratulations%',            'Other',    NULL,                   NULL,                'Low',    TRUE)
) AS v(msg, type, email, pillar, value, spam)
JOIN inquiries i ON i.message LIKE v.msg
LEFT JOIN users   u ON u.staff_email = v.email
LEFT JOIN pillars p ON p.pillar_name = v.pillar;

INSERT INTO ai_overrides (suggestion_id, user_id, field_changed, original_value, corrected_value)
SELECT s.suggestion_id, (SELECT user_id FROM users WHERE staff_email = 'ben.mara@example.org'),
       'suggested_owner_id', 'Ana Talo', 'Ben Mara'
FROM ai_suggestions s JOIN inquiries i ON i.inquiry_id = s.inquiry_id
WHERE i.message LIKE 'We are a construction firm%';

-- Who funds what (real relationships; amounts unknown so left NULL).
INSERT INTO project_funding (project_id, account_id, period_start, notes)
SELECT p.project_id, a.account_id, DATE '2025-01-01', v.notes
FROM (VALUES
    ('school-fees',   'Lindley Family', NULL),
    ('wash-stations', 'Lindley Family', NULL),
    ('school-fees',   'The Church of Jesus Christ of Latter-day Saints (Solomon Islands)', 'Church P-13 education funds'),
    ('wash-stations', 'Orchard Charities', 'Main funder to date (SRCA presentation)')
) AS v(slug, account, notes)
JOIN projects p ON p.slug = v.slug
JOIN accounts a ON a.account_name = v.account;

-- -----------------------------------------------------------------------------
-- Field entries
-- Fixed UUIDs (as a phone would generate) so other rows can reference them.
-- -----------------------------------------------------------------------------

-- BASELINE: SRCA's real historical totals (SRCA program data, Nov 2026),
-- loaded once so the public numbers start from the truth, not zero.
INSERT INTO field_entries (entry_id, project_id, recorded_by, entry_type, entry_date, latitude, longitude,
                           notes, review_status, reviewed_by, reviewed_at)
SELECT v.id::uuid, p.project_id, a.user_id, 'Baseline', DATE '2026-11-30', p.latitude, p.longitude,
       v.notes, 'Approved', a.user_id, TIMESTAMPTZ '2026-11-30 12:00+00'
FROM (VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'school-fees',   'Baseline from SRCA program data, Nov 2026: children kept in school this year.'),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'wash-stations', 'Baseline from SRCA program data, Nov 2026: WASH stations built and people served.'),
    ('aaaaaaaa-0000-4000-8000-000000000003', 'food-support',  'Baseline from SRCA program data, Nov 2026: widows and single mothers receiving food.')
) AS v(id, slug, notes)
JOIN projects p ON p.slug = v.slug
CROSS JOIN (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org') a;

INSERT INTO field_entry_metrics (entry_id, metric_type_id, metric_value, period_start, period_end)
SELECT v.id::uuid, m.metric_type_id, v.val, DATE '2025-01-01', DATE '2026-11-30'
FROM (VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'Students supported',      977),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'WASH stations completed', 105),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'People with clean water', 450),
    ('aaaaaaaa-0000-4000-8000-000000000003', 'Food support recipients',  65)
) AS v(id, metric, val)
JOIN metric_types m ON m.metric_name = v.metric;

-- SAMPLE entries recorded by field staff: some approved, some waiting for review.
INSERT INTO field_entries (entry_id, project_id, recorded_by, entry_type, entry_date, latitude, longitude,
                           notes, review_status, reviewed_by, reviewed_at, created_at, synced_at)
SELECT v.id::uuid, p.project_id, rec.user_id, v.type, CURRENT_DATE - v.days_ago,
       p.latitude + 0.002, p.longitude + 0.002, v.notes, v.status,
       CASE WHEN v.status = 'Pending' THEN NULL ELSE rev.user_id END,
       CASE WHEN v.status = 'Pending' THEN NULL ELSE CURRENT_TIMESTAMP - (v.days_ago - 1) * INTERVAL '1 day' END,
       CURRENT_TIMESTAMP - v.days_ago * INTERVAL '1 day',
       CURRENT_TIMESTAMP - (v.days_ago - 1) * INTERVAL '1 day'
FROM (VALUES
    ('bbbbbbbb-0000-4000-8000-000000000001', 'home-repairs',   'lia.koa@example.org',   'Project visit',   10,
     'SAMPLE: roof and wall repairs completed for three widows'' homes.', 'Approved'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'cafe-shave-ice', 'peter.sau@example.org', 'Business update', 8,
     'SAMPLE: trial month of pop-up sales before the pilot opens.', 'Approved'),
    ('bbbbbbbb-0000-4000-8000-000000000003', 'wash-stations',  'lia.koa@example.org',   'Project visit',   3,
     'SAMPLE: two new WASH stations finished in Tenaru.', 'Pending'),
    ('bbbbbbbb-0000-4000-8000-000000000004', 'school-fees',    'peter.sau@example.org', 'Success story',   2,
     'SAMPLE: Mary started Form 4 this year after her fees were covered and wants to become a nurse.', 'Pending'),
    ('bbbbbbbb-0000-4000-8000-000000000005', 'food-support',   'lia.koa@example.org',   'People served',   1,
     'SAMPLE: monthly food distribution.', 'Rejected')
) AS v(id, slug, recorder, type, days_ago, notes, status)
JOIN projects p   ON p.slug = v.slug
JOIN users    rec ON rec.staff_email = v.recorder
CROSS JOIN (SELECT user_id FROM users WHERE staff_email = 'ben.mara@example.org') rev;

UPDATE field_entries SET review_notes = 'Duplicate of the paper report already entered; please re-check the count.'
WHERE entry_id = 'bbbbbbbb-0000-4000-8000-000000000005';

INSERT INTO field_entry_metrics (entry_id, metric_type_id, metric_value, period_start, period_end)
SELECT v.id::uuid, m.metric_type_id, v.val, fe.entry_date - v.span, fe.entry_date
FROM (VALUES
    ('bbbbbbbb-0000-4000-8000-000000000001', 'Homes repaired',          3,    0),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Employees',               4,    29),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Hours worked',            480,  29),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Monthly revenue',         6200, 29),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'Monthly expenses',        5400, 29),
    ('bbbbbbbb-0000-4000-8000-000000000003', 'WASH stations completed', 2,    0),
    ('bbbbbbbb-0000-4000-8000-000000000003', 'People with clean water', 9,    0),
    ('bbbbbbbb-0000-4000-8000-000000000005', 'Food support recipients', 65,   0)
) AS v(id, metric, val, span)
JOIN field_entries fe ON fe.entry_id = v.id::uuid
JOIN metric_types  m  ON m.metric_name = v.metric;

-- A sync conflict: Peter edited the WASH visit offline while Lia also changed it.
-- The server kept Lia's version and saved Peter's here for staff to choose.
UPDATE field_entries SET version_number = 2 WHERE entry_id = 'bbbbbbbb-0000-4000-8000-000000000003';
INSERT INTO field_entry_revisions (revision_id, entry_id, base_version, submitted_by, proposed_payload)
VALUES (
    'cccccccc-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000003', 1,
    (SELECT user_id FROM users WHERE staff_email = 'peter.sau@example.org'),
    '{"entry_date": null, "notes": "SAMPLE: three WASH stations finished in Tenaru (one more than first reported).",
      "metrics": {"WASH stations completed": 3, "People with clean water": 13}}'::jsonb
);

-- Consent for the success story and its photo. Mary is a minor, so a
-- guardian name is required (the CHECK constraint enforces it).
INSERT INTO consents (subject_reference, is_minor, guardian_name, consent_method, consent_scope, granted_at, recorded_by)
VALUES ('Mary (student, sample)', TRUE, 'Sample guardian name', 'Written form', 'Photo and story',
        CURRENT_TIMESTAMP - INTERVAL '2 days',
        (SELECT user_id FROM users WHERE staff_email = 'peter.sau@example.org'));

INSERT INTO entry_consent (entry_id, consent_id)
SELECT 'bbbbbbbb-0000-4000-8000-000000000004', consent_id FROM consents WHERE subject_reference = 'Mary (student, sample)';

-- Photos. Files don't exist yet: the app should show a placeholder when a
-- storage_key can't be found.
INSERT INTO media (media_id, entry_id, project_id, storage_key, thumbnail_key, caption, alt_text, shows_people, uploaded_by)
VALUES
    ('dddddddd-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000004',
     (SELECT project_id FROM projects WHERE slug = 'school-fees'),
     'uploads/sample/student-mary.jpg', 'uploads/sample/student-mary-thumb.jpg',
     'Mary on her first day of Form 4 (sample).', 'A student in a school uniform holding her books.', TRUE,
     (SELECT user_id FROM users WHERE staff_email = 'peter.sau@example.org')),
    ('dddddddd-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000001',
     (SELECT project_id FROM projects WHERE slug = 'home-repairs'),
     'uploads/sample/home-repair.jpg', 'uploads/sample/home-repair-thumb.jpg',
     'New roofing on a repaired home (sample).', 'A small wooden house with a new metal roof.', FALSE,
     (SELECT user_id FROM users WHERE staff_email = 'lia.koa@example.org'));

INSERT INTO media_consent (media_id, consent_id)
SELECT 'dddddddd-0000-4000-8000-000000000001', consent_id FROM consents WHERE subject_reference = 'Mary (student, sample)';

-- -----------------------------------------------------------------------------
-- Website content (published so the public site has something to show)
-- -----------------------------------------------------------------------------
INSERT INTO content_items (slug, content_type, pillar_id, project_id)
SELECT v.slug, v.type, pl.pillar_id, p.project_id
FROM (VALUES
    ('home',              'Homepage',            NULL,                NULL),
    ('about',             'About page',          NULL,                NULL),
    ('education',         'Pillar page',         'Education',         NULL),
    ('basic-human-needs', 'Pillar page',         'Basic Human Needs', NULL),
    ('job-creation',      'Pillar page',         'Job Creation',      NULL),
    ('get-involved',      'Get involved page',   NULL,                NULL),
    ('accountability',    'Accountability page', NULL,                NULL),
    ('contact',           'Contact page',        NULL,                NULL),
    ('business-cafe-shave-ice', 'Business profile', NULL,             'cafe-shave-ice')
) AS v(slug, type, pillar, project_slug)
LEFT JOIN pillars  pl ON pl.pillar_name = v.pillar
LEFT JOIN projects p  ON p.slug = v.project_slug;

-- Version 1 of each page, published by the demo admin.
INSERT INTO content_revisions (content_id, version_number, title, body, status, created_by, published_by, published_at)
SELECT ci.content_id, 1, v.title, v.body, 'Published', u.user_id, u.user_id, CURRENT_TIMESTAMP - INTERVAL '7 days'
FROM (VALUES
    ('home', 'Rising Together, Caring Forever',
     'We uplift families in the Solomon Islands by bridging the gap between need and opportunity, with dignity, faith and self-reliance.'),
    ('about', 'About Solomon Rise & Care',
     'Solomon Rise and Care Association is a charitable trust registered under the Charitable Trust Act (CT 134 of 2026). Founded by Corey and Janis Lindley after an 18-month mission in the Solomon Islands, SRCA is run by a local team based in Honiara.'),
    ('education', 'Education',
     'In the Solomon Islands, families pay school fees, and without help many children simply can''t attend. We cover school fees from nursery through Form 7, provide uniforms, books and supplies for families with no income, and mentor students.'),
    ('basic-human-needs', 'Basic Human Needs',
     'We build WASH stations (water tank, toilet, shower and sink) at members'' homes, repair and reinforce homes for widows, the elderly and single parents, and provide food support for those with no way to earn a living.'),
    ('job-creation', 'Job Creation',
     'After more than 600 microloans, we learned most borrowers had never held a job. Our new model is a job first, then a business: SRCA-owned businesses hire community members so they learn to hold a job before running their own.'),
    ('get-involved', 'Get Involved',
     'Whether you are a donor, a university or a business, there is a way to help. Choose your path below and tell us about yourself.'),
    ('accountability', 'Accountability',
     'SRCA uses cash-based accounting with monthly reports to donors and authorities. All expenditures are reviewed and approved.'),
    ('contact', 'Contact Us',
     'Solomon Rise and Care Association, Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands. PO Box 739, Honiara.'),
    ('business-cafe-shave-ice', 'Café & Shave Ice Pilot',
     'A six-month pilot led by the SRCA women''s team, hiring community members to learn to hold a job.')
) AS v(slug, title, body)
JOIN content_items ci ON ci.slug = v.slug
CROSS JOIN (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org') u;

-- Version history example: a newer draft of the home page waiting to be published.
INSERT INTO content_revisions (content_id, version_number, title, body, status, created_by)
SELECT content_id, 2, 'Rising Together, Caring Forever',
       'We uplift families in the Solomon Islands by bridging the gap between need and opportunity. Since 2025 we have kept 977 children in school and built 105 WASH stations.',
       'Submitted', (SELECT user_id FROM users WHERE staff_email = 'ben.mara@example.org')
FROM content_items WHERE slug = 'home';

-- The success story as a draft linked to its field entry.
INSERT INTO content_items (slug, content_type, entry_id)
VALUES ('story-mary-form-4', 'Story', 'bbbbbbbb-0000-4000-8000-000000000004');
INSERT INTO content_revisions (content_id, version_number, title, body, hero_media_id, status, created_by)
SELECT content_id, 1, 'Mary''s next step', 'SAMPLE: Mary started Form 4 this year and wants to become a nurse.',
       'dddddddd-0000-4000-8000-000000000001', 'Draft',
       (SELECT user_id FROM users WHERE staff_email = 'ben.mara@example.org')
FROM content_items WHERE slug = 'story-mary-form-4';

-- -----------------------------------------------------------------------------
-- Accountability (PLACEHOLDER figures until SRCA shares monthly reports)
-- -----------------------------------------------------------------------------
INSERT INTO fund_allocations (period_month, pillar_id, category, amount_usd, notes)
SELECT v.month::date, pl.pillar_id, v.category, v.amount, 'PLACEHOLDER: replace with SRCA monthly report'
FROM (VALUES
    ('2026-09-01', 'Education',         'Programs',   18000),
    ('2026-09-01', 'Basic Human Needs', 'Programs',   14000),
    ('2026-09-01', NULL,                'Operations',  4000),
    ('2026-10-01', 'Education',         'Programs',   18500),
    ('2026-10-01', 'Basic Human Needs', 'Programs',   15500),
    ('2026-10-01', NULL,                'Operations',  4100),
    ('2026-11-01', 'Education',         'Programs',   17800),
    ('2026-11-01', 'Basic Human Needs', 'Programs',   16200),
    ('2026-11-01', 'Job Creation',      'Programs',    3000),
    ('2026-11-01', NULL,                'Operations',  4200)
) AS v(month, pillar, category, amount)
LEFT JOIN pillars pl ON pl.pillar_name = v.pillar;

INSERT INTO documents (title, document_type, storage_key, report_year, uploaded_by, published_at)
VALUES ('Charitable Trust registration (CT 134 of 2026)', 'Legal status', 'uploads/sample/ct-134-2026.pdf', 2026,
        (SELECT user_id FROM users WHERE staff_email = 'ana.talo@example.org'), CURRENT_TIMESTAMP - INTERVAL '7 days');

-- -----------------------------------------------------------------------------
-- A few audit log rows so the audit page isn't empty
-- -----------------------------------------------------------------------------
INSERT INTO audit_logs (user_id, action, table_name, record_identifier, details, created_at)
SELECT u.user_id, v.action, v.tbl, v.rec, v.details::jsonb, CURRENT_TIMESTAMP - v.age
FROM (VALUES
    ('ana.talo@example.org', 'publish', 'content_revisions', 'home v1',       '{"status": "Published"}',                        INTERVAL '7 days'),
    ('ben.mara@example.org', 'approve', 'field_entries',     'bbbbbbbb-0000-4000-8000-000000000001', '{"review_status": "Approved"}', INTERVAL '9 days'),
    ('ana.talo@example.org', 'export',  'accounts',          'CRM export',    '{"rows": 9, "filters": {"status": "all"}}',      INTERVAL '2 days')
) AS v(email, action, tbl, rec, details, age)
JOIN users u ON u.staff_email = v.email;

COMMIT;
