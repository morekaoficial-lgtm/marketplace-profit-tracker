import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: parseInt(process.env.PORT || "3002", 10),
  nodeEnv: process.env.NODE_ENV || "development",

  ml: {
    appId: process.env.ML_APP_ID || "",
    clientSecret: process.env.ML_CLIENT_SECRET || "",
    accessToken: process.env.ML_ACCESS_TOKEN || "",
    refreshToken: process.env.ML_REFRESH_TOKEN || "",
    userId: process.env.ML_USER_ID || "",
  },

  // Umbral configurable: días de stock restantes antes de marcar como crítico
  criticalDaysThreshold: parseInt(process.env.CRITICAL_DAYS_THRESHOLD || "7", 10),
  // Umbral de stock bajo (unidades)
  lowStockThreshold: parseInt(process.env.LOW_STOCK_THRESHOLD || "5", 10),
} as const;

export function validateEnv(): void {
  const required = ["ML_ACCESS_TOKEN", "ML_USER_ID"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(", ")}`);
  }
}
