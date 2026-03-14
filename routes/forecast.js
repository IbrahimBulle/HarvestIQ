const express = require("express");
const router = express.Router();
const db = require("../db");

router.get("/", (req, res) => {

    const sql = `
        SELECT i.name, d.predicted_quantity, d.forecast_date
        FROM demand_forecast d
        JOIN inventory i ON d.item_id = i.id
        ORDER BY d.forecast_date
    `;

    db.query(sql, (err, results) => {
        if(err) return res.status(500).json({error: err.message});
        res.json(results);
    });

});

module.exports = router;