BEGIN;
ALTER TABLE project ALTER COLUMN latitude DROP NOT NULL, ALTER COLUMN longitude DROP NOT NULL,
  ADD COLUMN field_uuid uuid UNIQUE, ADD COLUMN village varchar(120),
  ADD COLUMN merged_into int REFERENCES project;
CREATE TABLE field_project_distinct(first_id int REFERENCES project,second_id int REFERENCES project,PRIMARY KEY(first_id,second_id),CHECK(first_id<second_id));
CREATE TABLE field_school (school_id serial PRIMARY KEY, name varchar(150) NOT NULL);
CREATE UNIQUE INDEX field_school_name ON field_school(lower(name));
ALTER TABLE field_entry ALTER COLUMN pillar_id DROP NOT NULL, DROP CONSTRAINT field_entry_one_target,
  ADD CONSTRAINT field_entry_target CHECK (num_nonnulls(project_id,business_id)<=1),
  DROP CONSTRAINT field_location_present,
  ADD CONSTRAINT field_location_pair CHECK ((latitude IS NULL)=(longitude IS NULL) AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
  ADD COLUMN capture_version int NOT NULL DEFAULT 1,
  ADD COLUMN school_id int REFERENCES field_school, ADD COLUMN school_name varchar(150),
  ADD COLUMN family_name varchar(120), ADD COLUMN purchase_note text,
  ADD COLUMN fee_class text, ADD COLUMN payment_sbd numeric(12,2), ADD COLUMN payment_reference varchar(120),
  ADD COLUMN public_province varchar(50), ADD COLUMN station varchar(120), ADD COLUMN business_hint varchar(150),
  ADD COLUMN missing_details text[] NOT NULL DEFAULT '{}', ADD COLUMN filed boolean NOT NULL DEFAULT false,
  ADD COLUMN superseded boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX verified_fee_reference ON field_entry(school_id,lower(payment_reference))
  WHERE capture_version=2 AND fee_class='School fee' AND review_status='approved' AND NOT superseded;
ALTER TABLE consent_person ADD COLUMN signature bytea;
ALTER TABLE story ADD COLUMN signature bytea;
ALTER TABLE field_entry ADD CONSTRAINT legacy_entry_target CHECK (capture_version>=2 OR (pillar_id IS NOT NULL AND num_nonnulls(project_id,business_id)=1));
ALTER TABLE entry_conflict ADD COLUMN alternative_id int REFERENCES field_entry;
CREATE TABLE field_revision (id bigserial PRIMARY KEY, entry_id int REFERENCES field_entry, recorded_at timestamptz NOT NULL DEFAULT now(), previous_record jsonb NOT NULL);
INSERT INTO srca_release(version) VALUES ('005_field_capture');
COMMIT;
