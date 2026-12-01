// PostgreSQL connection pool.
// Locally: values come from .env.
// On AWS: values come from Elastic Beanstalk environment properties
// (later we can load them from Secrets Manager instead).
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || "srca",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "",
  // RDS requires SSL; local Postgres usually doesn't.
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

module.exports = pool;
