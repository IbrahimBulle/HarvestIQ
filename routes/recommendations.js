const express = require("express");
const router = express.Router();
const db = require("../db");

router.get("/", (req, res) => {
  const sql = `
    SELECT
      i.id,
      i.name,
      i.category,
      i.quantity,
      IFNULL(f.predicted_quantity, 0) AS predicted_quantity,
      f.forecast_date
    FROM inventory i
    LEFT JOIN demand_forecast f
      ON f.item_id = i.id
      AND f.forecast_date = (
        SELECT MAX(f2.forecast_date)
        FROM demand_forecast f2
        WHERE f2.item_id = i.id
      )
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    const items = (results || []).map((row) => {
      const stock = Number(row.quantity) || 0;
      const forecast = Number(row.predicted_quantity) || 0;
      const recommended = Math.max(forecast - stock, 0);
      const coverageDays = forecast > 0 ? Number((stock / forecast).toFixed(2)) : null;

      return {
        id: row.id,
        name: row.name,
        category: row.category,
        stock_quantity: stock,
        predicted_quantity: forecast,
        recommended_order: recommended,
        coverage_ratio: coverageDays,
        forecast_date: row.forecast_date
      };
    });

    items.sort((a, b) => b.recommended_order - a.recommended_order);
    res.json(items);
  });
});

module.exports = router;
