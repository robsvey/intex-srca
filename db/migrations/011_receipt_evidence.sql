BEGIN;
-- Several versions of the same school receipt can refer to one private paper photograph.
-- The photo row remains the authority for access, withdrawal and storage.
CREATE TABLE receipt_evidence_reference (
  field_entry_id integer NOT NULL REFERENCES field_entry ON DELETE CASCADE,
  photo_id integer NOT NULL REFERENCES photo ON DELETE CASCADE,
  PRIMARY KEY(field_entry_id,photo_id)
);
CREATE VIEW field_entry_evidence AS
  SELECT field_entry_id,photo_id FROM photo WHERE withdrawn_at IS NULL
  UNION ALL
  SELECT r.field_entry_id,p.photo_id FROM receipt_evidence_reference r JOIN photo p USING(photo_id)
  WHERE p.original_kind='paper' AND p.withdrawn_at IS NULL AND p.field_entry_id<>r.field_entry_id;

-- A school receipt conflict is an edit to the same visit. Independent monthly reports
-- can also conflict; those have a different entry type and must keep separate evidence.
WITH RECURSIVE inherited(field_entry_id,photo_id) AS (
  SELECT p.field_entry_id,p.photo_id FROM photo p
  JOIN field_entry f USING(field_entry_id) WHERE p.original_kind='paper' AND f.entry_type='school_payment'
  UNION
  SELECT x.alternative_id,i.photo_id FROM inherited i JOIN entry_conflict x USING(field_entry_id)
  JOIN field_entry alt ON alt.field_entry_id=x.alternative_id AND alt.entry_type='school_payment'
  WHERE NOT EXISTS(SELECT 1 FROM photo own WHERE own.field_entry_id=alt.field_entry_id AND own.original_kind='paper')
)
INSERT INTO receipt_evidence_reference
  SELECT i.field_entry_id,i.photo_id FROM inherited i JOIN photo p USING(photo_id)
  WHERE p.field_entry_id<>i.field_entry_id;
UPDATE field_entry f SET missing_details=array_remove(missing_details,'Receipt photo')
WHERE entry_type='school_payment' AND 'Receipt photo'=ANY(missing_details)
AND EXISTS (SELECT 1 FROM field_entry_evidence e JOIN photo p USING(photo_id)
            WHERE e.field_entry_id=f.field_entry_id AND p.original_kind='paper');
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='srca_app') THEN
    REVOKE ALL ON field_entry_evidence, receipt_evidence_reference FROM srca_app;
    GRANT SELECT ON field_entry_evidence TO srca_app;
    GRANT SELECT, INSERT ON receipt_evidence_reference TO srca_app;
  END IF;
END $$;
INSERT INTO srca_release(version) VALUES ('011_receipt_evidence');
COMMIT;
