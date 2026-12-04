-- Run after 06_inquiry_follow_up.sql. Keep standalone contacts visible in the
-- inbox when they submit an inquiry or staff remove an existing account link.
BEGIN;

ALTER TABLE contacts ALTER COLUMN account_id DROP NOT NULL;

CREATE OR REPLACE VIEW vw_inquiry_overview AS
SELECT
    i.inquiry_id,
    i.inquiry_type,
    i.submitted_at,
    i.is_spam,
    c.contact_id,
    c.first_name || ' ' || c.last_name AS contact_name,
    c.email,
    a.account_id,
    a.account_name,
    a.status        AS account_status,
    i.owner_user_id,
    response.first_responded_at,
    -- Count weekdays after the submission day up to today (or up to the first reply).
    (SELECT COUNT(*)
       FROM generate_series(i.submitted_at::date + 1,
                            COALESCE(response.first_responded_at, CURRENT_TIMESTAMP)::date,
                            INTERVAL '1 day') AS d
      WHERE EXTRACT(ISODOW FROM d) < 6)::INTEGER AS business_days_waiting,
    (response.first_responded_at IS NULL
     AND i.status = 'New'
     AND NOT i.is_spam
     AND (SELECT COUNT(*)
            FROM generate_series(i.submitted_at::date + 1, CURRENT_DATE, INTERVAL '1 day') AS d
           WHERE EXTRACT(ISODOW FROM d) < 6) >= 5) AS is_overdue,
    CASE WHEN i.status = 'New' AND response.first_responded_at IS NOT NULL
         THEN 'Contacted' ELSE i.status END AS inquiry_status
FROM inquiries i
JOIN contacts  c ON c.contact_id = i.contact_id
LEFT JOIN accounts a ON a.account_id = c.account_id
LEFT JOIN LATERAL (
    SELECT MIN(r.sent_at) AS first_responded_at
    FROM inquiry_replies r
    WHERE r.inquiry_id = i.inquiry_id
      AND NOT r.is_auto_reply          -- the automatic email doesn't count as a response
      AND r.sent_at IS NOT NULL
) fr ON TRUE
CROSS JOIN LATERAL (
    SELECT LEAST(fr.first_responded_at, i.marked_responded_at) AS first_responded_at
) response;

COMMIT;
