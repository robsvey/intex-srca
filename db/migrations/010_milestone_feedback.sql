BEGIN;
ALTER TABLE milestone_report
  ADD COLUMN review_note varchar(1500),
  ADD COLUMN review_requested_at timestamptz,
  ADD COLUMN prior_body text;
INSERT INTO srca_release(version) VALUES ('010_milestone_feedback');
COMMIT;
