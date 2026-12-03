BEGIN;
-- The application records and reads audit events. Only the migration owner administers the table.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='srca_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM srca_app;
  END IF;
END $$;
INSERT INTO srca_release(version) VALUES ('008_audit_permissions');
COMMIT;
