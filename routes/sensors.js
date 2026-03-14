const express = require("express");
const router = express.Router();
const db = require("../db");

module.exports = (io) => {

    // Add sensor reading
    router.post("/add", (req, res) => {
        const { location, temperature, humidity } = req.body;
        const temp = Number(temperature);
        const hum = Number(humidity);

        if (!location || !Number.isFinite(temp) || !Number.isFinite(hum)) {
            return res.status(400).json({ error: "Invalid location, temperature, or humidity" });
        }

        // Insert sensor data
        const sql = `INSERT INTO sensor_data (location, temperature, humidity) VALUES (?, ?, ?)`;
        db.query(sql, [location, temp, hum], err => {
            if(err) return res.status(500).json({ error: err.message });

            // Check inventory items in this location with safe_temperature set
            const alertSQL = `
                SELECT id, name, safe_temperature FROM inventory
                WHERE storage_location = ? AND safe_temperature IS NOT NULL
            `;
            db.query(alertSQL, [location], (err, items) => {
                if(err) return console.error(err.message);

                items.forEach(item => {
                    const safe = Number(item.safe_temperature);

                    if(!Number.isFinite(safe)) return; // skip if no safe temp

                    // Temperature outside +-5C
                    if(temp > safe + 5 || temp < safe - 5){
                        const alertMessage = `Item ${item.name} temperature out of safe range! Current: ${temp}°C, Safe: ${safe}°C`;

                        // Insert alert
                        db.query(
                            "INSERT INTO alerts (alert_type, message) VALUES (?, ?)",
                            ["Temperature", alertMessage],
                            (err) => { if(err) console.error(err); }
                        );

                        // Insert into waste_records (quantity 1, can customize)
                        db.query(
                            "INSERT INTO waste_records (item_id, quantity, reason, waste_date) VALUES (?, ?, ?, NOW())",
                            [item.id, 1, alertMessage],
                            (err) => { if(err) console.error(err); }
                        );

                        // Emit WebSocket alert
                        io.emit("alert", { type: "Temperature", message: alertMessage, item: item.name, temperature: temp });
                    }
                });
            });

            // Emit the new sensor reading for charts
            io.emit("sensorUpdate", { location, temperature: temp, humidity: hum, recorded_at: new Date() });

            res.json({ message: "Sensor data saved and inventory checked" });
        });
    });

    // Get last 20 sensor readings
    router.get("/", (req, res) => {
        db.query(
            "SELECT * FROM sensor_data ORDER BY recorded_at DESC LIMIT 20",
            (err, result) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json(result);
            }
        );
    });

    // Compliance score by storage location
    router.get("/compliance", (req, res) => {
        const readingsSql = `
            SELECT location, temperature, recorded_at
            FROM sensor_data
            ORDER BY recorded_at DESC
            LIMIT 200
        `;
        const inventorySql = `
            SELECT storage_location, safe_temperature
            FROM inventory
            WHERE storage_location IS NOT NULL
              AND safe_temperature IS NOT NULL
        `;

        db.query(readingsSql, (readErr, readings) => {
            if (readErr) return res.status(500).json({ error: readErr.message });

            db.query(inventorySql, (invErr, items) => {
                if (invErr) return res.status(500).json({ error: invErr.message });

                const safeByLocation = new Map();
                (items || []).forEach(item => {
                    const location = String(item.storage_location || "").trim();
                    const safeTemp = Number(item.safe_temperature);
                    if (!location || !Number.isFinite(safeTemp)) return;
                    const list = safeByLocation.get(location) || [];
                    list.push(safeTemp);
                    safeByLocation.set(location, list);
                });

                const compliance = {};
                (readings || []).forEach(reading => {
                    const location = String(reading.location || "").trim();
                    const temp = Number(reading.temperature);
                    if (!location || !Number.isFinite(temp)) return;
                    const safeList = safeByLocation.get(location);
                    if (!safeList || safeList.length === 0) return;
                    const avgSafe = safeList.reduce((sum, val) => sum + val, 0) / safeList.length;
                    const within = Math.abs(temp - avgSafe) <= 5;

                    if (!compliance[location]) {
                        compliance[location] = { total: 0, ok: 0, avgSafe };
                    }
                    compliance[location].total += 1;
                    if (within) compliance[location].ok += 1;
                });

                const response = Object.entries(compliance).map(([location, data]) => {
                    const percent = data.total > 0 ? Math.round((data.ok / data.total) * 100) : 0;
                    return {
                        location,
                        compliance_percent: percent,
                        avg_safe_temperature: Number(data.avgSafe.toFixed(1))
                    };
                });

                response.sort((a, b) => b.compliance_percent - a.compliance_percent);
                res.json(response);
            });
        });
    });


    return router;
};
