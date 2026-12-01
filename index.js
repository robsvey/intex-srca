// Entry point for the SRCA web app.
// One Express app serves the public site, the staff admin area, and the field app.

require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");

const app = express();

// Elastic Beanstalk sets PORT (8080). Locally we fall back to 3000.
const PORT = process.env.PORT || 3000;

// Views (EJS templates) and static files (CSS, JS, images)
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// Parse form posts and JSON bodies
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session cookie for staff login (IS 403 needs cookies)
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: process.env.NODE_ENV === "production" },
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
