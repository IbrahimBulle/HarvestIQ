const express = require("express");
const router = express.Router();
const db = require("../db");

router.get("/", (req, res) => {

    const sql = `
        SELECT 
            i.name,
            r.stock_quantity,
            r.predicted_demand,
            r.risk_level,
            r.risk_score,
            r.created_at
        FROM waste_risk_predictions r
        JOIN inventory i ON r.item_id = i.id
        ORDER BY r.created_at DESC
    `;

    db.query(sql, (err, result) => {
        if(err) return res.status(500).json({error: err.message});
        res.json(result);
    });

});

module.exports = router;