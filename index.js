// Entry point for the SRCA web app.
// One Express app serves the public site, the staff admin area, and the field app.

require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const db = require("./db/db");

const app = express();

// Elastic Beanstalk sets PORT (8080). Locally we fall back to 3000.
const PORT = process.env.PORT || 3000;

// On AWS, traffic reaches Express through the load balancer, which handles HTTPS.
// "trust proxy" tells Express to believe the X-Forwarded-Proto header the load
// balancer adds, so it knows the original request was HTTPS. Without this,
// secure cookies are never sent and staff can't stay logged in.
app.set("trust proxy", 1);

// Views (EJS templates) and static files (CSS, JS, images)
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// Parse form posts and JSON bodies
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session cookie for staff login (IS 403 needs cookies).
// Sessions are stored in PostgreSQL instead of server memory, so a user stays
// logged in even when the load balancer sends them to a different server.
app.use(
  session({
    store: new PgSession({
      pool: db,                    // reuse the app's database connection pool
      tableName: "session",
      createTableIfMissing: true,  // creates the table locally; it already exists on RDS
    }),
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,                                  // JavaScript in the page can't read it
      secure: process.env.NODE_ENV === "production",   // HTTPS-only on AWS
      sameSite: "lax",                                 // basic CSRF protection
      maxAge: 1000 * 60 * 60 * 8,                      // log out after 8 hours
    },
  })
);

// Routes
app.use("/", require("./routes/public"));
// Add later: app.use("/admin", require("./routes/admin"));
// Add later: app.use("/field", require("./routes/field"));

// Health check for the load balancer and for testing deploys
app.get("/health", (req, res) => res.json({ status: "ok" }));

// 404 page
app.use((req, res) => res.status(404).render("404", { title: "Page not found" }));

app.listen(PORT, () => console.log(`SRCA app running on http://localhost:${PORT}`));