const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const inventoryRoutes = require("./routes/inventory");
const sensorRoutes = require("./routes/sensors");
const wasteRoutes = require("./routes/waste");
const salesRoutes = require("./routes/sales");
const alertsRoutes = require("./routes/alerts");
const forecastRoutes = require("./routes/forecast");
const wasteRiskRoutes = require("./routes/wasteRisk");
const aiRoutes = require("./routes/ai");
const recommendationsRoutes = require("./routes/recommendations");
const db = require("./db");


const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT || 5000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "*";

const io = new Server(server, {
    cors: { origin: CLIENT_ORIGIN }
});

app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

// Routes
app.use("/inventory", inventoryRoutes);
app.use("/sensors", sensorRoutes(io)); // pass io to sensors route
app.use("/waste", wasteRoutes);
app.use("/sales", salesRoutes);
app.use("/alerts", alertsRoutes);
app.use("/waste-risk", wasteRiskRoutes);
app.use("/forecast", forecastRoutes);
app.use("/ai", aiRoutes);
app.use("/recommendations", recommendationsRoutes);

app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});

// WebSocket connection
io.on("connection", (socket) => {
    console.log("Client connected via WebSocket");
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

const shouldAutoScan = String(process.env.AUTO_SCAN_EXPIRED || "").toLowerCase() === "true";
const scanIntervalHours = Number(process.env.AUTO_SCAN_EXPIRED_INTERVAL_HOURS || 24);

if (shouldAutoScan) {
    const scanExpired = () => {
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
            if (err) return console.error("Auto scan expired failed:", err.message);
            console.log(`Auto scan expired inserted ${result.affectedRows} records`);
        });
    };

    scanExpired();
    setInterval(scanExpired, scanIntervalHours * 60 * 60 * 1000);
}
