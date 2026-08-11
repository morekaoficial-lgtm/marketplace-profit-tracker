import { env } from "../config/env.js";
import { mlClient } from "./mlClient.js";

export interface ItemAnalysis {
  id: string;
  title: string;
  sku?: string;
  thumbnail: string;
  permalink: string;
  price: number;
  currentStock: number;
  soldLast7Days: number;
  dailySalesRate: number; // unidades por día
  daysUntilStockout: number; // días hasta agotarse
  isCritical: boolean; // se agota en < 7 días
  isLowStock: boolean; // stock < umbral
  status: string; // active / paused / etc
  hasFull: boolean; // tiene fulfillment FULL
  variationsCount: number;
  pausedAt?: string; // fecha en que se pausó automáticamente
}

interface SalesByItem {
  [itemId: string]: number; // total unidades vendidas
}

export class InventoryAnalyzer {
  private cache: ItemAnalysis[] | null = null;
  private cacheTime: number = 0;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutos

  /** Obtener análisis completo (con cache) */
  async analyze(): Promise<ItemAnalysis[]> {
    const now = Date.now();
    if (this.cache && now - this.cacheTime < this.CACHE_TTL) {
      return this.cache;
    }

    const analysis = await this.doAnalyze();
    this.cache = analysis;
    this.cacheTime = now;
    return analysis;
  }

  /** Forzar refresco del análisis */
  async refresh(): Promise<ItemAnalysis[]> {
    this.cache = null;
    return this.analyze();
  }

  private async doAnalyze(): Promise<ItemAnalysis[]> {
    console.log("[Analyzer] Iniciando análisis de inventario...");

    // 1. Obtener todos los items
    const items = await mlClient.getAllItems();
    console.log(`[Analyzer] ${items.length} items obtenidos`);

    // 2. Obtener ventas de los últimos 7 días
    const { fromDate, toDate } = this.getLast7DaysRange();
    const orders = await mlClient.getPaidOrders(fromDate, toDate);
    console.log(`[Analyzer] ${orders.length} órdenes en los últimos 7 días`);

    // 3. Agrupar ventas por item
    const salesByItem = this.aggregateSales(orders);

    // 4. Analizar cada item
    const analysis: ItemAnalysis[] = items.map((item) => {
      const sold = salesByItem[item.id] || 0;
      const stock = item.available_quantity || 0;
      const dailyRate = sold / 7; // promedio diario
      const daysUntil = dailyRate > 0 ? Math.floor(stock / dailyRate) : 999;

      // Detectar si tiene FULL (por shipping mode o tags)
      const hasFull = item.shipping?.mode === "me2" || item.shipping?.tags?.includes("self_service_in") || false;

      return {
        id: item.id,
        title: item.title,
        sku: item.seller_custom_field,
        thumbnail: item.thumbnail,
        permalink: item.permalink,
        price: item.price,
        currentStock: stock,
        soldLast7Days: sold,
        dailySalesRate: parseFloat(dailyRate.toFixed(2)),
        daysUntilStockout: daysUntil,
        isCritical: daysUntil < env.criticalDaysThreshold && stock > 0,
        isLowStock: stock <= env.lowStockThreshold,
        status: item.status,
        hasFull,
        variationsCount: item.variations?.length || 0,
      };
    });

    // Ordenar: críticos primero, luego por días hasta agotarse
    analysis.sort((a, b) => {
      if (a.isCritical && !b.isCritical) return -1;
      if (!a.isCritical && b.isCritical) return 1;
      return a.daysUntilStockout - b.daysUntilStockout;
    });

    console.log(`[Analyzer] Análisis completo: ${analysis.length} items, ${analysis.filter((i) => i.isCritical).length} críticos`);
    return analysis;
  }

  /** Obtener solo items críticos */
  async getCriticalItems(): Promise<ItemAnalysis[]> {
    const all = await this.analyze();
    return all.filter((i) => i.isCritical);
  }

  /** Pausar todos los items críticos */
  async pauseCriticalItems(): Promise<{ success: string[]; failed: string[] }> {
    const critical = await this.getCriticalItems();
    const success: string[] = [];
    const failed: string[] = [];

    for (const item of critical) {
      if (item.status === "active") {
        const ok = await mlClient.pauseItem(item.id);
        if (ok) {
          success.push(item.id);
          item.status = "paused";
          item.pausedAt = new Date().toISOString();
        } else {
          failed.push(item.id);
        }
      }
    }

    return { success, failed };
  }

  private getLast7DaysRange(): { fromDate: string; toDate: string } {
    const now = new Date();
    const toDate = now.toISOString().split("T")[0];
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const fromDate = from.toISOString().split("T")[0];
    return { fromDate, toDate };
  }

  private aggregateSales(orders: any[]): SalesByItem {
    const sales: SalesByItem = {};
    for (const order of orders) {
      for (const orderItem of order.order_items || []) {
        const itemId = orderItem.item_id;
        const qty = orderItem.quantity || 1;
        sales[itemId] = (sales[itemId] || 0) + qty;
      }
    }
    return sales;
  }
}

export const analyzer = new InventoryAnalyzer();
