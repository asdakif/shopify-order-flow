import type { Order } from "../domain/types.js";

/**
 * Source of newly-paid orders to process. The mock reads fixtures; a real
 * implementation would pull from a Shopify webhook queue or poll the Admin API
 * for orders since the last cursor. The pipeline doesn't care which.
 */
export interface OrderSource {
  fetchNewPaidOrders(): Promise<Order[]>;
}
