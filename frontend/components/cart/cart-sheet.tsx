"use client";

import { useRef } from "react";
import { Icon } from "@/components/icon";
import { useShop } from "@/components/shop-provider";
import { itemCount, plural, rupees } from "@/lib/format";
import { CartPanel } from "./cart-panel";

/** Small screens: a bar with the item count and total that opens the cart as a sheet. */
export function CartSheet() {
  const { cart } = useShop().cart;
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const count = cart ? itemCount(cart) : 0;

  return (
    <div className="shrink-0 lg:hidden">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="flex min-h-11 w-full items-center justify-between bg-leaf px-4 font-semibold text-white"
      >
        <span className="tabular-nums">
          {cart && count > 0 ? `${plural(count, "item")}, ${rupees(cart.total)}` : "Cart is empty"}
        </span>
        <span className="flex items-center gap-1">
          View cart
          <Icon name="chevron" className="size-4 rotate-180" />
        </span>
      </button>
      {/* The browser handles focus trapping and the Escape key for a modal dialog. */}
      <dialog
        ref={dialog}
        aria-labelledby="cart-sheet-title"
        onClick={(event) => event.target === event.currentTarget && close()}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl text-ink backdrop:bg-ink/60"
      >
        <div className="p-4 pb-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="cart-sheet-title" className="text-2xl">
              Your cart
            </h2>
            <button type="button" aria-label="Close cart" onClick={close} className="p-2.5">
              <Icon name="close" />
            </button>
          </div>
          <CartPanel onReview={close} />
        </div>
      </dialog>
    </div>
  );
}
