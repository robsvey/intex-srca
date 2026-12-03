BEGIN;
ALTER TABLE staff
  ADD COLUMN invitation_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN field_passcode_hash text,
  ADD COLUMN field_email_override boolean,
  ADD COLUMN access_version integer NOT NULL DEFAULT 1,
  ADD COLUMN field_failures integer NOT NULL DEFAULT 0,
  ADD COLUMN field_retry_at timestamptz,
  ADD COLUMN passcode_version integer NOT NULL DEFAULT 0;
CREATE TABLE field_access_policy (
  singleton boolean PRIMARY KEY CHECK (singleton),
  require_email boolean NOT NULL DEFAULT false
);
INSERT INTO field_access_policy(singleton) VALUES(true);
CREATE TABLE staff_access_link (
  staff_id integer NOT NULL REFERENCES staff,
  purpose text NOT NULL CHECK (purpose IN ('invite','reset')),
  nonce uuid NOT NULL UNIQUE,
  job_id bigint NOT NULL UNIQUE REFERENCES mail_outbox ON DELETE CASCADE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY(staff_id,purpose)
);
INSERT INTO srca_release(version) VALUES ('009_teammate_access');
COMMIT;
