BEGIN;

CREATE TABLE IF NOT EXISTS university_problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(150) NOT NULL,
  description VARCHAR(3000) NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Open', 'Closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS university_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  problem_id UUID NOT NULL REFERENCES university_problems(id),
  team VARCHAR(150) NOT NULL,
  university VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  proposal VARCHAR(5000) NOT NULL,
  decision TEXT NOT NULL DEFAULT 'Pending' CHECK (decision IN ('Pending', 'Approved', 'Declined')),
  scores SMALLINT[] CHECK (cardinality(scores) = 5 AND array_position(scores, NULL) IS NULL AND 1 <= ALL(scores) AND 5 >= ALL(scores)),
  review_notes VARCHAR(2000),
  reviewed_by INTEGER REFERENCES users(user_id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(problem_id, email),
  CHECK (decision <> 'Approved' OR scores IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS university_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES university_applications(id),
  title VARCHAR(150) NOT NULL,
  due_date DATE NOT NULL,
  amount_sbd NUMERIC(12,2) NOT NULL CHECK (amount_sbd >= 0),
  progress_report VARCHAR(3000),
  released_on DATE,
  CHECK (released_on IS NULL OR (amount_sbd > 0 AND nullif(btrim(progress_report), '') IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS university_milestones_application_idx ON university_milestones(application_id);
COMMIT;
