-- 001_init.sql
-- Starting schema. Replace with the IS 402 normalized (3NF) script.
-- Rule: never edit a migration after it has been run on RDS.
-- Make a new numbered file instead (002_..., 003_...).

CREATE TABLE IF NOT EXISTS inquiry (
  inquiry_id   SERIAL PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  email        VARCHAR(255) NOT NULL,
  organization VARCHAR(150),
  message      TEXT NOT NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'new',
  created_at   TIMESTAMP NOT NULL DEFAULT NOW()
);
