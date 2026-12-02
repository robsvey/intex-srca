// PostgreSQL connection pool.
// Locally: values come from .env.
// On AWS: values come from Elastic Beanstalk environment properties
// (later we can load them from Secrets Manager instead).
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || "srca",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "",
  // RDS requires SSL; local Postgres usually doesn't.
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true, ca: fs.readFileSync(process.env.DB_CA_FILE || path.join(__dirname, "../infra/sydney-rds-ca.pem"), "utf8") } : false,
});

module.exports = pool;
