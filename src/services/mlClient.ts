import { env } from "../config/env.js";

const ML_API_BASE = "https://api.mercadolibre.com";
const REQUEST_TIMEOUT = 15000;

interface MLItem {
  id: string;
  title: string;
  seller_custom_field?: string;
  available_quantity: number;
  sold_quantity: number;
  status: string;
  permalink: string;
  thumbnail: string;
  price: number;
  shipping?: { mode: string; tags: string[] };
  variations?: Array<{
    id: number;
    seller_custom_field?: string;
    available_quantity: number;
    sold_quantity: number;
  }>;
}

interface MLOrderItem {
  item_id: string;
  variation_id?: number;
  quantity: number;
}

interface MLOrder {
  id: number;
  status: string;
  date_created: string;
  order_items: MLOrderItem[];
}

interface MLTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: number;
}

export class MLClient {
  private accessToken: string = env.ml.accessToken;
  private refreshToken: string = env.ml.refreshToken;
  private tokenExpiry: Date = new Date(Date.now() + 6 * 60 * 60 * 1000);
  private userId: string = env.ml.userId;

  /** Helper: fetch con timeout */
  private async fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      return res;
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Refrescar token de ML */
  async refreshAccessToken(): Promise<void> {
    try {
      const response = await this.fetchWithTimeout(`${ML_API_BASE}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: env.ml.appId,
          client_secret: env.ml.clientSecret,
          refresh_token: this.refreshToken,
        }),
      });

      if (!response.ok) throw new Error(`Refresh failed: ${response.status}`);

      const data: MLTokenResponse = await response.json();
      this.accessToken = data.access_token;
      this.refreshToken = data.refresh_token;
      this.tokenExpiry = new Date(Date.now() + data.expires_in * 1000);
      console.log(`[ML] Token refreshed, expires in ${data.expires_in}s`);
    } catch (error: any) {
      console.error("[ML] Token refresh error:", error.message);
      throw error;
    }
  }

  private async ensureToken(): Promise<void> {
    if (new Date() > this.tokenExpiry) {
      await this.refreshAccessToken();
    }
  }

  /** Obtener todos los items del vendedor */
  async getAllItems(): Promise<MLItem[]> {
    await this.ensureToken();
    const items: MLItem[] = [];
    let offset = 0;
    const limit = 50;

    while (true) {
      const url = `${ML_API_BASE}/users/${this.userId}/items/search?access_token=${this.accessToken}&offset=${offset}&limit=${limit}`;
      const res = await this.fetchWithTimeout(url, { headers: { Accept: "application/json" } });
      if (!res.ok) {
        console.error("[ML] getAllItems error:", res.status);
        break;
      }
      const data = await res.json();
      const ids: string[] = data.results || [];
      if (ids.length === 0) break;

      // Fetch details in batch (ML supports multi-get)
      const details = await this.getItemsDetailsBatch(ids);
      items.push(...details);

      offset += limit;
      if (offset >= (data.paging?.total || 0)) break;
    }

    return items;
  }

  /** Obtener detalles de múltiples items (multi-get) */
  private async getItemsDetailsBatch(itemIds: string[]): Promise<MLItem[]> {
    await this.ensureToken();
    if (itemIds.length === 0) return [];

    const idsParam = itemIds.join(",");
    const url = `${ML_API_BASE}/items?ids=${idsParam}&access_token=${this.accessToken}`;
    const res = await this.fetchWithTimeout(url, { headers: { Accept: "application/json" } });

    if (!res.ok) {
      console.error("[ML] getItemsDetailsBatch error:", res.status);
      return [];
    }

    const data = await res.json();
    return data
      .filter((d: any) => d.code === 200)
      .map((d: any) => d.body as MLItem);
  }

  /** Obtener órdenes pagadas en un rango de fechas */
  async getPaidOrders(fromDate: string, toDate: string): Promise<MLOrder[]> {
    await this.ensureToken();
    const orders: MLOrder[] = [];
    let offset = 0;
    const limit = 50;

    while (true) {
      const url = `${ML_API_BASE}/orders/search?seller=${this.userId}&order.status=paid&order.date_created.from=${fromDate}T00:00:00.000-04:00&order.date_created.to=${toDate}T23:59:59.999-04:00&access_token=${this.accessToken}&offset=${offset}&limit=${limit}`;
      const res = await this.fetchWithTimeout(url, { headers: { Accept: "application/json" } });

      if (!res.ok) {
        console.error("[ML] getPaidOrders error:", res.status);
        break;
      }

      const data = await res.json();
      const results: MLOrder[] = data.results || [];
      if (results.length === 0) break;

      orders.push(...results);
      offset += limit;
      if (offset >= (data.paging?.total || 0)) break;
    }

    return orders;
  }

  /** Pausar una publicación */
  async pauseItem(itemId: string): Promise<boolean> {
    await this.ensureToken();
    try {
      const res = await this.fetchWithTimeout(`${ML_API_BASE}/items/${itemId}?access_token=${this.accessToken}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "paused" }),
      });

      if (!res.ok) {
        console.error("[ML] pauseItem error:", itemId, res.status);
        return false;
      }
      console.log("[ML] Item paused:", itemId);
      return true;
    } catch (error: any) {
      console.error("[ML] pauseItem exception:", itemId, error.message);
      return false;
    }
  }

  /** Reanudar una publicación */
  async activateItem(itemId: string): Promise<boolean> {
    await this.ensureToken();
    try {
      const res = await this.fetchWithTimeout(`${ML_API_BASE}/items/${itemId}?access_token=${this.accessToken}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "active" }),
      });

      if (!res.ok) {
        console.error("[ML] activateItem error:", itemId, res.status);
        return false;
      }
      console.log("[ML] Item activated:", itemId);
      return true;
    } catch (error: any) {
      console.error("[ML] activateItem exception:", itemId, error.message);
      return false;
    }
  }

  getUserId(): string {
    return this.userId;
  }
}

export const mlClient = new MLClient();
