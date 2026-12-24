import type { Cart, Diet, Order, OrderStatus } from "./types";

const TIME_ZONE = "Asia/Kolkata"; // Twiggy delivers only in India

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: TIME_ZONE,
  });

export const indianHour = (now = new Date()) =>
  Number(
    now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: TIME_ZONE }),
  );

export const itemCount = (cart: Pick<Cart, "items">) =>
  cart.items.reduce((count, line) => count + line.quantity, 0);

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export const DIETS: { value: Diet; label: string; hint: string }[] = [
  { value: "veg", label: "Vegetarian", hint: "No egg, meat or fish" },
  { value: "eggetarian", label: "Eggetarian", hint: "Vegetarian plus egg" },
  { value: "jain", label: "Jain", hint: "Only dishes marked Jain-friendly" },
  { value: "nonveg", label: "Non-vegetarian", hint: "Everything" },
];

export const ALLERGENS: Record<string, string> = {
  dairy: "Dairy",
  gluten: "Gluten",
  peanut: "Peanut",
  tree_nut: "Tree nuts",
  soy: "Soy",
  egg: "Egg",
  shellfish: "Shellfish",
  fish: "Fish",
};

export const allergenLabel = (name: string) => ALLERGENS[name] ?? name.replaceAll("_", " ");

export const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];

export const ORDER_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PLACED", label: "Placed" },
  { status: "ACCEPTED", label: "Accepted" },
  { status: "PREPARING", label: "Cooking" },
  { status: "OUT_FOR_DELIVERY", label: "On the way" },
  { status: "DELIVERED", label: "Delivered" },
];

export const ORDER_HEADLINES: Record<OrderStatus, string> = {
  PLACED: "Order placed",
  ACCEPTED: "The restaurant accepted your order",
  PREPARING: "Your food is being cooked",
  OUT_FOR_DELIVERY: "Your food is on the way",
  DELIVERED: "Delivered. Enjoy your meal",
  CANCELLED: "Order cancelled",
};

export const isFinished = (order: Order) =>
  order.status === "DELIVERED" || order.status === "CANCELLED";
