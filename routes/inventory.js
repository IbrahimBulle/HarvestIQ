const express = require("express");
const router = express.Router();
const db = require("../db");

const toNumber = (value) => {
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
};

const toOptionalNumber = (value) => {
    if (value === undefined || value === null || value === "") return null;
    return toNumber(value);
};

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

// Get all inventory
router.get("/", (req, res) => {
    db.query("SELECT * FROM inventory", (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(result);
    });
});

// Scan expired items and record waste (idempotent per day)
router.post("/scan-expired", (req, res) => {
    const sql = `
        INSERT INTO waste_records (item_id, quantity, reason, waste_date)
        SELECT i.id, i.quantity, 'Expired', CURDATE()
        FROM inventory i
        WHERE i.expiry_date < CURDATE()
          AND i.quantity > 0
          AND NOT EXISTS (
              SELECT 1
              FROM waste_records w
              WHERE w.item_id = i.id
                AND w.reason = 'Expired'
                AND w.waste_date = CURDATE()
          )
    `;

    db.query(sql, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({
            message: "Expired inventory scanned",
            inserted: result.affectedRows
        });
    });
});

// Add inventory item
router.post("/add", (req, res) => {
    const { name, category, quantity, expiry_date, safe_temperature, storage_location } = req.body;

    const quantityNum = toNumber(quantity);
    const safeTempNum = toOptionalNumber(safe_temperature);
    const storageLocation = (storage_location || "").trim();
    const storageLocationValue = storageLocation === "" ? null : storageLocation;

    if (!name || !category || !expiry_date || quantityNum === null || quantityNum < 0) {
        return res.status(400).json({ error: "Invalid name, category, quantity, or expiry_date" });
    }
    if (safeTempNum === null && safe_temperature !== undefined && safe_temperature !== null && safe_temperature !== "") {
        return res.status(400).json({ error: "Invalid safe_temperature" });
    }

    const sql = `
        INSERT INTO inventory 
        (name, category, quantity, expiry_date, safe_temperature, storage_location)
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [name, category, quantityNum, expiry_date, safeTempNum, storageLocationValue],
        (err, result) => {
        if (err) return res.status(500).json({ message: err.message });
        res.json({ message: "Item added successfully", id: result.insertId });
        }
    );
});

// Sell an item
router.post("/sell", (req, res) => {
    const { item_id, quantity } = req.body;

    const itemId = toNumber(item_id);
    const quantityNum = toNumber(quantity);

    if (!Number.isInteger(itemId) || itemId <= 0 || quantityNum === null || quantityNum <= 0) {
        return res.status(400).json({ error: "Invalid item_id or quantity" });
    }

    // 1. Check inventory
    db.query("SELECT quantity, name, expiry_date FROM inventory WHERE id = ?", [itemId], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: "Item not found" });

        const currentQty = toNumber(results[0].quantity);
        const itemName = results[0].name;
        const expiryDate = parseDateOnly(results[0].expiry_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (currentQty === null) {
            return res.status(500).json({ error: "Invalid inventory quantity" });
        }
        if (expiryDate && expiryDate < today) {
            return res.status(400).json({ error: "Cannot sell expired items" });
        }
        if (currentQty < quantityNum) {
            return res.status(400).json({ error: `Not enough stock. Only ${currentQty} available.` });
        }

        // 2. Update inventory
        const newQty = currentQty - quantityNum;
        db.query("UPDATE inventory SET quantity = ? WHERE id = ?", [newQty, itemId], (err) => {
            if (err) return res.status(500).json({ error: err.message });

            // 3. Insert into sales
            db.query("INSERT INTO sales (item_id, quantity) VALUES (?, ?)", [itemId, quantityNum], (err) => {
                if (err) return res.status(500).json({ error: err.message });

                res.json({ message: `${quantityNum} ${itemName} sold successfully.` });
            });
        });
    });
});

// Update inventory item
router.put("/update/:id", (req, res) => {
    const { name, category, quantity, expiry_date, safe_temperature, storage_location } = req.body;
    const { id } = req.params;

    const idNum = toNumber(id);
    const quantityNum = toNumber(quantity);
    const safeTempNum = toOptionalNumber(safe_temperature);
    const storageLocation = (storage_location || "").trim();
    const storageLocationValue = storageLocation === "" ? null : storageLocation;

    if (!Number.isInteger(idNum) || idNum <= 0) {
        return res.status(400).json({ error: "Invalid inventory id" });
    }
    if (!name || !category || !expiry_date || quantityNum === null || quantityNum < 0) {
        return res.status(400).json({ error: "Invalid name, category, quantity, or expiry_date" });
    }
    if (safeTempNum === null && safe_temperature !== undefined && safe_temperature !== null && safe_temperature !== "") {
        return res.status(400).json({ error: "Invalid safe_temperature" });
    }

    const sql = `
        UPDATE inventory
        SET name=?, category=?, quantity=?, expiry_date=?, safe_temperature=?, storage_location=?
        WHERE id=?
    `;

    db.query(
        sql,
        [name, category, quantityNum, expiry_date, safeTempNum, storageLocationValue, idNum],
        (err) => {
        if (err) return res.status(500).json({ message: err.message });
        res.json({ message: "Item updated successfully" });
        }
    );
});

// Delete item
router.delete("/delete/:id", (req, res) => {
    const { id } = req.params;
    const idNum = toNumber(id);

    if (!Number.isInteger(idNum) || idNum <= 0) {
        return res.status(400).json({ error: "Invalid inventory id" });
    }

    db.query("SELECT expiry_date FROM inventory WHERE id = ?", [idNum], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: "Item not found" });

        const expiryDate = parseDateOnly(results[0].expiry_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (!expiryDate || expiryDate >= today) {
            return res.status(400).json({ error: "Item has not expired yet" });
        }

        const sql = "DELETE FROM inventory WHERE id = ?";
        db.query(sql, [idNum], err => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Expired item deleted" });
        });
    });
});

module.exports = router;
