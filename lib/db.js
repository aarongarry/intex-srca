/*
  One shared Knex (PostgreSQL) connection pool for the whole app.

  Why a separate file: every route file needs the database, and requiring this module
  everywhere gives them all the SAME pool. Creating a new Knex instance per file would
  open a new set of connections each time and could exhaust the database's limit.

  Settings come from .env locally and from Beanstalk environment properties on AWS
  (where the real values are pulled from Secrets Manager, per the IS 404 requirements).
*/
const knex = require("knex");

// Connection details, shared with the session store in index.js so both use the same DB.
const connection = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "srca",
  // RDS/Aurora PostgreSQL require encrypted connections by default (rds.force_ssl).
  // Locally there's no certificate, so SSL is switched on only when DB_SSL=true.
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
};

const db = knex({
  client: "pg",
  connection,
  // A small pool is plenty for a staff tool and keeps us well under RDS connection limits.
  pool: { min: 0, max: 10 },
});

module.exports = { db, connection };
