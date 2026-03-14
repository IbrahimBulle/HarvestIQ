const express = require("express");
const router = express.Router();
const db = require("../db");

// record waste
router.post("/add", (req, res) => {

    const { item_id, quantity, reason } = req.body;
    const itemId = Number(item_id);
    const quantityNum = Number(quantity);

    if (!Number.isInteger(itemId) || itemId <= 0 || !Number.isFinite(quantityNum) || quantityNum <= 0) {
        return res.status(400).json({ error: "Invalid item_id or quantity" });
    }

    const sql = `
    INSERT INTO waste_records (item_id, quantity, reason, waste_date)
    VALUES (?, ?, ?, CURDATE())
    `;

    db.query(sql, [itemId, quantityNum, reason || null], err => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Waste recorded" });
    });

});

router.get("/analytics", (req,res)=>{

const sql = `
SELECT inventory.name,
SUM(waste_records.quantity) AS total_waste
FROM waste_records
JOIN inventory ON waste_records.item_id = inventory.id
GROUP BY inventory.name
ORDER BY total_waste DESC
`;

db.query(sql,(err,result)=>{
    if(err) return res.status(500).json({ error: err.message });
    res.json(result);
});

});

router.get("/impact", (req, res) => {
    const columnCheck = `
        SELECT COUNT(*) AS count
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'inventory'
          AND COLUMN_NAME = 'unit_cost'
    `;

    db.query(columnCheck, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        const hasUnitCost = Number(result?.[0]?.count || 0) > 0;
        if (!hasUnitCost) {
            return res.json({ supported: false });
        }

        const sql = `
            SELECT
                SUM(w.quantity * i.unit_cost) AS total_cost,
                SUM(CASE WHEN w.waste_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
                    THEN w.quantity * i.unit_cost ELSE 0 END) AS cost_30_days
            FROM waste_records w
            JOIN inventory i ON w.item_id = i.id
        `;

        db.query(sql, (costErr, rows) => {
            if (costErr) return res.status(500).json({ error: costErr.message });
            const totalCost = Number(rows?.[0]?.total_cost || 0);
            const cost30 = Number(rows?.[0]?.cost_30_days || 0);
            res.json({
                supported: true,
                total_cost: Number(totalCost.toFixed(2)),
                cost_30_days: Number(cost30.toFixed(2))
            });
        });
    });
});

module.exports = router;
