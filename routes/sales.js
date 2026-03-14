const express = require("express");
const router = express.Router();
const db = require("../db");

const parseDateOnly = (value) => {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    }
    const datePart = String(value).split("T")[0];
    const parts = datePart.split("-");
    if (parts.length !== 3) return null;
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
    return new Date(year, month - 1, day);
};

// record sale
router.post("/add", (req, res) => {

    const { item_id, quantity } = req.body;
    const itemId = Number(item_id);
    const quantityNum = Number(quantity);

    if (!Number.isInteger(itemId) || itemId <= 0 || !Number.isFinite(quantityNum) || quantityNum <= 0) {
        return res.status(400).json({ error: "Invalid item_id or quantity" });
    }

    db.query(
        "SELECT expiry_date FROM inventory WHERE id = ?",
        [itemId],
        (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            if (results.length === 0) return res.status(404).json({ error: "Item not found" });

            const expiryDate = parseDateOnly(results[0].expiry_date);
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            if (expiryDate && expiryDate < today) {
                return res.status(400).json({ error: "Cannot sell expired items" });
            }

            const sql = `
            INSERT INTO sales (item_id, quantity, sale_date)
            VALUES (?, ?, CURDATE())
            `;

            db.query(sql, [itemId, quantityNum], err => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: "Sale recorded" });
            });
        }
    );

});

// simple demand prediction
router.get("/prediction", (req, res) => {

    const sql = `
    SELECT item_id, AVG(quantity) AS predicted_demand
    FROM sales
    GROUP BY item_id
    `;

    db.query(sql, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(result);
    });

});

module.exports = router;
