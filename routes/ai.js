const express = require("express");
const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const router = express.Router();

const pythonBin = process.env.PYTHON_BIN || "python3";
const rootDir = path.resolve(__dirname, "..");
const metricsPath = path.join(rootDir, "data", "model_metrics.json");

const readMetrics = () => {
  try {
    const raw = fs.readFileSync(metricsPath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    return { forecast: { mae: null, last_run: null } };
  }
};

const writeMetrics = (data) => {
  try {
    fs.mkdirSync(path.dirname(metricsPath), { recursive: true });
    fs.writeFileSync(metricsPath, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Failed to write metrics", err.message);
  }
};

const runScript = (scriptName, res, onComplete) => {
  const scriptPath = path.join(rootDir, scriptName);
  execFile(
    pythonBin,
    [scriptPath],
    { timeout: 120000 },
    (err, stdout, stderr) => {
      if (err) {
        return res.status(500).json({
          error: "Script failed",
          details: err.message,
          stderr: stderr || ""
        });
      }
      const response = {
        message: "Script completed",
        output: stdout || "",
        warnings: stderr || ""
      };
      if (onComplete) {
        onComplete(stdout || "", stderr || "");
      }
      res.json(response);
    }
  );
};

router.post("/forecast/run", (req, res) => {
  runScript("demand_forecast.py", res, (stdout) => {
    const metrics = readMetrics();
    const match = stdout.match(/Model MAE:\s*([0-9.]+)/i);
    metrics.forecast = metrics.forecast || { mae: null, last_run: null };
    metrics.forecast.last_run = new Date().toISOString();
    if (match) {
      metrics.forecast.mae = Number(match[1]);
    }
    writeMetrics(metrics);
  });
});

router.post("/waste-risk/run", (req, res) => {
  runScript("waste_risk_prediction.py", res);
});

router.get("/forecast/status", (req, res) => {
  const metrics = readMetrics();
  res.json(metrics.forecast || { mae: null, last_run: null });
});

module.exports = router;
