// Public pages for donors, partners, and NGOs.
const express = require("express");
const router = express.Router();
const db = require("../db/db");

router.get("/", (req, res) => {
  res.render("index", { title: "Solomon Rise and Care" });
});

// Quick check that the app can reach the database. Remove before the final demo.
router.get("/db-check", async (req, res) => {
  try {
    const result = await db.query("SELECT NOW() AS time");
    res.json({ database: "connected", time: result.rows[0].time });
  } catch (err) {
    console.error(err);
    res.status(500).json({ database: "error", message: err.message });
  }
});

module.exports = router;
