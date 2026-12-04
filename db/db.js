// PostgreSQL connection pool.
// Locally: values come from .env.
// On AWS: values come from Elastic Beanstalk environment properties
// (later we can load them from Secrets Manager instead).
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

// A pool keeps a few database connections open and reuses them, so each query doesn't have to log in to Postgres again.
// Every route that runs SQL goes through this, using db.query(sql, values).
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || "srca",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "",
  // RDS requires SSL; local Postgres usually doesn't.
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true, ca: fs.readFileSync(process.env.DB_CA_FILE || path.join(__dirname, "../infra/sydney-rds-ca.pem"), "utf8") } : false,
});

// In our queries we write $1, $2 for values and pass the values separately. That way user input is never
// pasted into the SQL text, which protects against SQL injection.
module.exports = pool;
