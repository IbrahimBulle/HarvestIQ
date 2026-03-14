const express = require("express");
const router = express.Router();
const db = require("../db");

// Expiry alerts
router.get("/expiry", (req, res) => {
    const sql = `
        SELECT id, name, quantity, expiry_date,
        CASE
            WHEN expiry_date < CURDATE() THEN 'Expired'
            ELSE 'Expiring Soon'
        END AS status
        FROM inventory
        WHERE expiry_date <= DATE_ADD(CURDATE(), INTERVAL 3 DAY)
    `;

    db.query(sql, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(result);
    });
});

// All temperature alerts (optional API)
router.get("/temperature", (req, res) => {
    const sql = `
        SELECT * FROM alerts
        WHERE alert_type = 'Temperature'
        ORDER BY created_at DESC
        LIMIT 50
    `;
    db.query(sql, (err, result) => {
        if(err) return res.status(500).json({ error: err.message });
        res.json(result);
    });
});

module.exports = router;