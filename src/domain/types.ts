/** Minimal Shopify order shape needed to drive the per-order automation. */

export interface Customer {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Total orders this customer has placed (1 = first-time buyer). */
  ordersCount: number;
}

export interface OrderLine {
  title: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: string;
  name: string; // "#1001"
  createdAt: string; // ISO
  currencyCode: string;
  totalPrice: number;
  financialStatus: "paid" | "pending" | "refunded" | "partially_refunded";
  customer: Customer;
  lines: OrderLine[];
}
