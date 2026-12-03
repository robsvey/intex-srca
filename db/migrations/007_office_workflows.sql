BEGIN;
CREATE TABLE public_directory_item (
  id serial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('Document','Leader','Partner','Donor contact')),
  title varchar(150) NOT NULL, detail varchar(200), website varchar(500),
  document_date date, pdf bytea, permitted boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT false, version int NOT NULL DEFAULT 1,
  CHECK (NOT published OR permitted),
  CHECK (kind<>'Document' OR (document_date IS NOT NULL AND pdf IS NOT NULL))
);
CREATE UNIQUE INDEX public_donor_contact ON public_directory_item(kind) WHERE kind='Donor contact' AND published;
INSERT INTO public_directory_item(kind,title,website,permitted,published)
  SELECT 'Partner',partner_name,website,show_publicly,show_publicly FROM partner;
ALTER TABLE inquiry ADD COLUMN organization_kind text, ADD COLUMN submitted_profile jsonb,
  ADD COLUMN reviewed_pillar_id int REFERENCES pillar, ADD COLUMN priority text, ADD COLUMN routing_reason text;
CREATE TABLE contact_preference_event (
  id bigserial PRIMARY KEY,contact_id int NOT NULL REFERENCES contact,
  subscribed boolean NOT NULL, source text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE contact_email_change (
  contact_id int PRIMARY KEY REFERENCES contact, old_email text NOT NULL,new_email text NOT NULL,
  token_hash text NOT NULL UNIQUE,expires_at timestamptz NOT NULL,requested_by int NOT NULL REFERENCES staff
);
CREATE TABLE staff_email_challenge (
  staff_id int PRIMARY KEY REFERENCES staff, session_key text NOT NULL, digest text NOT NULL,
  expires_at timestamptz NOT NULL,issued_at timestamptz NOT NULL DEFAULT now(), attempts int NOT NULL DEFAULT 0
);
CREATE TABLE triage_review (
  id bigserial PRIMARY KEY,inquiry_id int NOT NULL REFERENCES inquiry, staff_id int NOT NULL REFERENCES staff,
  proposed jsonb NOT NULL, reviewed jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO support_type(support_type_name) VALUES ('Mentoring') ON CONFLICT DO NOTHING;
ALTER TABLE university_application ADD COLUMN fit int CHECK(fit BETWEEN 0 AND 100),
  ADD COLUMN feasibility int CHECK(feasibility BETWEEN 0 AND 100), ADD COLUMN impact int CHECK(impact BETWEEN 0 AND 100);
CREATE TABLE milestone_plan (
  id serial PRIMARY KEY,application_id int NOT NULL REFERENCES university_application,
  title varchar(160) NOT NULL,due_date date NOT NULL,amount_sbd numeric(12,2) NOT NULL CHECK(amount_sbd>0)
);
ALTER TABLE milestone_report ADD COLUMN plan_id int REFERENCES milestone_plan,
  ADD COLUMN purpose_acknowledged_at timestamptz, ADD COLUMN release_approved_by int REFERENCES staff;
UPDATE milestone_report SET release_approved_by=r.recorded_by FROM milestone_release r WHERE r.report_id=milestone_report.id;
CREATE UNIQUE INDEX milestone_plan_report ON milestone_report(plan_id);
CREATE TABLE editorial_revision (
  id bigserial PRIMARY KEY, business_id int REFERENCES business, story_id int REFERENCES story,
  title text,body text NOT NULL,action text NOT NULL CHECK(action IN ('draft','publish','withdraw')),
  edited_by int REFERENCES staff, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(num_nonnulls(business_id,story_id)=1)
);
CREATE TABLE editorial_signature (
  revision_id bigint REFERENCES editorial_revision, person_id int REFERENCES consent_person,
  signature varchar(100) NOT NULL,witness int NOT NULL REFERENCES staff,signed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (revision_id,person_id)
);
ALTER TABLE story ADD COLUMN signed_text text, ADD COLUMN signed_title text;
UPDATE story SET signed_text=f.note,signed_title='Field story draft' FROM field_entry f WHERE f.field_entry_id=story.field_entry_id AND EXISTS (SELECT 1 FROM story_consent WHERE story_consent.story_id=story.story_id);
INSERT INTO editorial_revision(business_id,body,action) SELECT business_id,description,CASE WHEN published THEN 'publish' ELSE 'draft' END FROM business;
INSERT INTO editorial_revision(story_id,title,body,action) SELECT story_id,title,body,CASE status WHEN 'withdrawn' THEN 'withdraw' WHEN 'published' THEN 'publish' ELSE 'draft' END FROM story;
CREATE FUNCTION srca_business_days(started timestamptz, checked timestamptz) RETURNS int
LANGUAGE SQL STABLE AS $$
  SELECT count(*)::int FROM generate_series((started AT TIME ZONE 'Pacific/Guadalcanal')::date + 1,
    (checked AT TIME ZONE 'Pacific/Guadalcanal')::date, interval '1 day') d WHERE extract(isodow FROM d)<6
$$;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='srca_app') THEN
  REVOKE UPDATE,DELETE,TRUNCATE ON editorial_revision,editorial_signature,contact_preference_event,triage_review FROM srca_app;
END IF; END $$;
INSERT INTO srca_release(version) VALUES ('007_office_workflows');
COMMIT;
