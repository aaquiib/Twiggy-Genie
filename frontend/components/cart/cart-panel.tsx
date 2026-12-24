"use client";

import { BillTotal } from "@/components/bill-lines";
import { Icon } from "@/components/icon";
import { Notice } from "@/components/notice";
import { useShop } from "@/components/shop-provider";
import { rupees } from "@/lib/format";
import type { Line } from "@/lib/types";

const ROUND = "flex size-11 items-center justify-center hover:bg-ink/10 aria-disabled:opacity-40";

/** The live cart. onReview runs after asking Genie for a preview, so a sheet can close itself. */
export function CartPanel({ onReview }: { onReview?: () => void }) {
  const { cart: shopCart, chat } = useShop();
  const { cart, error, savingDish, setQuantity, refresh } = shopCart;

  if (!cart) {
    return error ? (
      <Notice
        action={
          <button type="button" onClick={() => void refresh()} className="btn underline">
            Try again
          </button>
        }
      >
        {error}
      </Notice>
    ) : (
      <div role="status" aria-label="Loading your cart" className="space-y-3">
        <div className="skeleton h-6 w-1/2" />
        <div className="skeleton h-14" />
        <div className="skeleton h-14" />
      </div>
    );
  }

  // The API returns dishes in any order. Sorting stops rows from jumping under the pointer.
  const lines = cart.items.toSorted((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-3">
      {error && <Notice>{error}</Notice>}
      {cart.items.length === 0 ? (
        <p className="text-ink-soft">Nothing here yet. Dishes you pick with Genie show up here.</p>
      ) : (
        <>
          <p className="leading-snug">
            <span className="block font-semibold">{cart.restaurant_name}</span>
            {cart.eta_minutes !== null && (
              <span className="text-ink-soft">Arrives in about {cart.eta_minutes} min</span>
            )}
          </p>
          <ul aria-label="Dishes" className="divide-y divide-line border-t border-line">
            {lines.map((line) => (
              <CartLine
                key={line.dish_id}
                line={line}
                saving={savingDish !== null}
                onQuantity={(quantity) => void setQuantity(line.dish_id, quantity)}
              />
            ))}
          </ul>
          <BillTotal total={cart.total} />
          <button
            type="button"
            disabled={chat.streaming || chat.loading}
            onClick={() => {
              void chat.send("Show me the order summary");
              onReview?.();
            }}
            className="btn btn-primary w-full"
          >
            Review order
          </button>
        </>
      )}
    </div>
  );
}

interface CartLineProps {
  line: Line;
  saving: boolean;
  onQuantity: (quantity: number) => void;
}

/** Buttons use aria-disabled while saving, because `disabled` would drop keyboard focus. */
function CartLine({ line, saving, onQuantity }: CartLineProps) {
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{line.name}</span>
        <span className="tabular-nums">{rupees(line.line_total)}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <div className="flex items-center overflow-hidden rounded-lg border border-edge">
          <button
            type="button"
            aria-label={`One less ${line.name}`}
            aria-disabled={saving}
            onClick={() => onQuantity(line.quantity - 1)}
            className={ROUND}
          >
            <Icon name="minus" className="size-4" />
          </button>
          <span aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">
            {line.quantity}
          </span>
          <button
            type="button"
            aria-label={`One more ${line.name}`}
            aria-disabled={saving || line.quantity >= 50}
            onClick={() => line.quantity < 50 && onQuantity(line.quantity + 1)}
            className={ROUND}
          >
            <Icon name="plus" className="size-4" />
          </button>
        </div>
        <button
          type="button"
          aria-label={`Remove ${line.name}`}
          aria-disabled={saving}
          onClick={() => onQuantity(0)}
          className={`${ROUND} rounded-lg text-ink-soft`}
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}
