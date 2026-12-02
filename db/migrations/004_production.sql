-- Apply once as the schema owner after 002. Existing classroom examples stay private.
BEGIN;
INSERT INTO staff_role(role_name,role_description) VALUES ('field','Records field visits')
ON CONFLICT (role_name) DO NOTHING;
INSERT INTO pillar(pillar_name,pillar_description) VALUES
('Education','School fees, registration and education support.'),('Basic Human Needs','Clean water, food and shelter.'),('Job Creation','Paid work and local business training.')
ON CONFLICT (pillar_name) DO NOTHING;
INSERT INTO support_type(support_type_name) VALUES ('Funding'),('Volunteering'),('In-kind donation'),('Technical expertise'),('Student project')
ON CONFLICT (support_type_name) DO NOTHING;
ALTER TABLE staff ADD COLUMN last_totp_step bigint;
ALTER TABLE inquiry ADD COLUMN client_uuid uuid UNIQUE,
    ADD COLUMN pipeline_stage text NOT NULL DEFAULT 'New',
    ADD COLUMN ai_state text NOT NULL DEFAULT 'pending',
    ADD COLUMN draft_reply text, ADD COLUMN draft_approved_by int REFERENCES staff;
ALTER TABLE field_entry ADD COLUMN public_verified boolean NOT NULL DEFAULT false,
    ADD COLUMN operating_cost numeric(12,2) CHECK (operating_cost >= 0),
    ADD COLUMN usd_per_sbd numeric(12,7) CHECK (usd_per_sbd > 0),
    ADD COLUMN village varchar(120), ADD COLUMN gps_accuracy real,
    ADD COLUMN review_note text, ADD COLUMN public_summary varchar(750);
ALTER TABLE field_entry ALTER COLUMN latitude DROP NOT NULL, ALTER COLUMN longitude DROP NOT NULL;
ALTER TABLE field_entry ADD CONSTRAINT field_location_present CHECK
  ((latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180 AND latitude IS NOT NULL AND longitude IS NOT NULL)
   OR (latitude IS NULL AND longitude IS NULL AND length(trim(village)) > 0 AND village IS NOT NULL));
ALTER TABLE business ADD COLUMN published boolean NOT NULL DEFAULT false;
ALTER TABLE photo ADD COLUMN client_uuid uuid UNIQUE, ADD COLUMN original_kind text NOT NULL DEFAULT 'internal',
    ADD COLUMN mime_type text, ADD COLUMN image_bytes bytea, ADD COLUMN signature bytea,
    ADD COLUMN consent_verified boolean NOT NULL DEFAULT false;
CREATE TABLE field_upload_part (
  staff_id int NOT NULL REFERENCES staff, mutation_id uuid NOT NULL, photo_uuid uuid NOT NULL,
  part smallint NOT NULL CHECK (part BETWEEN 0 AND 11), payload bytea NOT NULL CHECK(octet_length(payload) BETWEEN 1 AND 49152),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(staff_id,mutation_id,photo_uuid,part)
);
CREATE TABLE field_sync_request (
  mutation_id uuid PRIMARY KEY, staff_id int NOT NULL REFERENCES staff,
  entry_id int NOT NULL REFERENCES field_entry, response jsonb NOT NULL
);
CREATE TABLE university_call (
  id serial PRIMARY KEY, title varchar(150) NOT NULL, body text NOT NULL, open boolean NOT NULL DEFAULT false
);
CREATE TABLE university_application (
  id serial PRIMARY KEY, call_id int NOT NULL REFERENCES university_call, inquiry_id int NOT NULL UNIQUE REFERENCES inquiry,
  score int CHECK (score BETWEEN 0 AND 100), decision text NOT NULL DEFAULT 'Pending',
  token_hash text UNIQUE, token_expires timestamptz, reviewed_by int REFERENCES staff
);
CREATE TABLE milestone_report (
  id serial PRIMARY KEY, application_id int NOT NULL REFERENCES university_application, title varchar(160) NOT NULL,
  body text NOT NULL, status text NOT NULL DEFAULT 'Submitted', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE milestone_release (
  report_id int PRIMARY KEY REFERENCES milestone_report, amount_sbd numeric(12,2) NOT NULL CHECK(amount_sbd>0),
  reference varchar(120) NOT NULL, recorded_by int NOT NULL REFERENCES staff, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE mail_outbox (
  id bigserial PRIMARY KEY, inquiry_id int REFERENCES inquiry, recipient text NOT NULL, subject text NOT NULL,
  body text NOT NULL, kind text NOT NULL, sent_at timestamptz, attempts int NOT NULL DEFAULT 0,
  next_attempt timestamptz NOT NULL DEFAULT now(), UNIQUE(inquiry_id,kind)
);
CREATE TABLE team_annotation (
  id bigserial PRIMARY KEY, staff_id int NOT NULL REFERENCES staff, pathname varchar(220) NOT NULL,
  element_label varchar(160), note varchar(3000) NOT NULL, resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS session (
  sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expire_idx ON session(expire);
CREATE INDEX field_public_idx ON field_entry (entry_date) WHERE public_verified AND review_status='approved';
CREATE INDEX mail_pending_idx ON mail_outbox(next_attempt) WHERE sent_at IS NULL;
CREATE TABLE IF NOT EXISTS srca_release (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO srca_release(version) VALUES ('004_production');
COMMIT;
