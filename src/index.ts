import express from "express";
import { env, validateEnv } from "./config/env.js";
import routes from "./routes.js";
import { getDashboardHTML } from "./dashboard.js";

validateEnv();

const app = express();
const PORT = env.port;

app.use(express.json());

// Panel web
app.get("/", (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(getDashboardHTML());
});

// API
app.use("/api", routes);

// Health
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "ml-inventory-dashboard", port: PORT });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 ML Inventory Dashboard corriendo en puerto ${PORT}`);
  console.log(`📊 Panel web:     http://0.0.0.0:${PORT}/`);
  console.log(`📡 API inventory: GET  http://0.0.0.0:${PORT}/api/inventory`);
  console.log(`📡 API refresh:   GET  http://0.0.0.0:${PORT}/api/inventory/refresh`);
  console.log(`📡 API critical:  GET  http://0.0.0.0:${PORT}/api/inventory/critical`);
  console.log(`📡 Pause all:     POST http://0.0.0.0:${PORT}/api/inventory/pause-critical`);
});
