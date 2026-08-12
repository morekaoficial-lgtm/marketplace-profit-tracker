import { Router } from "express";
import { analyzer } from "../services/analyzer.js";
import { mlClient } from "../services/mlClient.js";

const router = Router();

/** GET /api/inventory — Obtener análisis actual (con cache) */
router.get("/inventory", async (_req, res) => {
  try {
    const items = await analyzer.analyze();
    res.json({ success: true, items, generatedAt: new Date().toISOString() });
  } catch (error: any) {
    console.error("[API] /inventory error:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/** GET /api/inventory/refresh — Forzar refresco del análisis */
router.get("/inventory/refresh", async (_req, res) => {
  try {
    const items = await analyzer.refresh();
    res.json({ success: true, items, generatedAt: new Date().toISOString() });
  } catch (error: any) {
    console.error("[API] /inventory/refresh error:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

/** GET /api/inventory/critical — Solo items críticos */
router.get("/inventory/critical", async (_req, res) => {
  try {
    const items = await analyzer.getCriticalItems();
    res.json({ success: true, items, count: items.length });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/inventory/pause-critical — Pausar todos los críticos */
router.post("/inventory/pause-critical", async (_req, res) => {
  try {
    const result = await analyzer.pauseCriticalItems();
    res.json({
      success: true,
      paused: result.success,
      failed: result.failed,
      pausedCount: result.success.length,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/inventory/pause/:itemId — Pausar un item específico */
router.post("/inventory/pause/:itemId", async (req, res) => {
  try {
    const { itemId } = req.params;
    const success = await mlClient.pauseItem(itemId);
    res.json({ success, itemId });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/inventory/activate/:itemId — Reanudar un item */
router.post("/inventory/activate/:itemId", async (req, res) => {
  try {
    const { itemId } = req.params;
    const success = await mlClient.activateItem(itemId);
    res.json({ success, itemId });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/** GET /health */
router.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "ml-inventory-dashboard" });
});

export default router;
