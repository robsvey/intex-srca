"""Write one standalone SQL file for the course database submission."""
from pathlib import Path

base = Path(__file__).resolve().parents[1] / "db" / "migrations"
print("""-- Solomon Rise & Care · Fall 2026. Classroom seed data only.
-- Run with psql -X -v ON_ERROR_STOP=1 -d a_new_empty_database -f this_file.sql
BEGIN;
SET LOCAL search_path = public, pg_catalog;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')) THEN
   RAISE EXCEPTION 'Use an empty database for the classroom submission.';
 END IF;
END $$;""")
for prefix in ("002", "003", "004", "005", "007", "008", "009", "010", "011"):
    source, = base.glob(prefix + "_*.sql")
    print("\n-- " + source.name)
    for line in source.read_text().splitlines():
        if line not in ("BEGIN;", "COMMIT;", "DROP TABLE IF EXISTS inquiry;"):
            print(line)
print("COMMIT;")
