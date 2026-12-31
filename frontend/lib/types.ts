// JSON shapes used by the API. They match backend/app/schemas.py.

export type Diet = "veg" | "eggetarian" | "jain" | "nonveg";

export interface ProfileIn {
  diet: Diet;
  allergens: string[];
  default_budget: number | null;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
}

export interface Profile extends ProfileIn {
  lat: number;
  lng: number;
}

export interface Line {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: Line[];
  total: number;
  eta_minutes: number | null;
}

export interface Preview {
  confirmation_id: string;
  expires_at: string;
  cart: Cart;
  delivery_address: string;
  needs_second_confirmation: boolean;
  warnings: string[];
}

/** A tap on a summary's button. The server acts on it without reading the words. */
export interface SummaryTap {
  answer: "yes" | "no";
  confirmation_id: string;
}

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface Order {
  order_id: string;
  status: OrderStatus;
  restaurant_id: string;
  restaurant_name: string;
  items: Line[];
  total: number;
  delivery_address: string;
  eta_minutes: number;
  placed_at: string;
  history: { status: OrderStatus; at: string }[];
  can_cancel: boolean;
}

export type CallLanguage = "english" | "hindi" | "hinglish";

export interface HistoryMessage {
  role: "user" | "assistant";
  text: string;
  on_call: boolean;
}

/** Everything POST /api/chat can stream. */
export type ChatEvent =
  | { type: "conversation"; data: { conversation_id: string } }
  | { type: "text"; data: { delta: string } }
  | { type: "tool_start"; data: { id: string; name: string; args: Record<string, unknown> } }
  | { type: "tool_end"; data: { id: string; name: string; ok: boolean; summary: string } }
  | { type: "cart"; data: Cart }
  | { type: "preview"; data: Preview }
  | { type: "warning"; data: Preview } // a very high total: agree to the amount first
  | { type: "order"; data: Order }
  | { type: "error"; data: { message: string } }
  | { type: "done"; data: unknown };
