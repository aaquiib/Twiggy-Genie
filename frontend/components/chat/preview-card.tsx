import { BillLines } from "@/components/bill-lines";
import { Icon } from "@/components/icon";
import type { PreviewState } from "@/lib/chat-state";
import { rupees } from "@/lib/format";
import type { Preview } from "@/lib/types";

interface Props {
  preview: Preview;
  state: PreviewState;
  disabled: boolean;
  onReply: (message: string) => void;
}

/** An order waiting for a yes. The buttons only send chat messages: Genie places the order. */
export function PreviewCard({ preview, state, disabled, onReply }: Props) {
  const { cart, delivery_address, needs_second_confirmation } = preview;
  const yes = needs_second_confirmation
    ? `Yes, I agree to pay ${rupees(cart.total)}`
    : "Yes, place the order";

  return (
    <div className="bill-shadow max-w-md">
      <section aria-label="Order summary" className="bill rounded-t-md px-4 pt-4">
        <h2 className="text-xl">{cart.restaurant_name}</h2>
        <p className="mb-3 text-ink-soft">
          {cart.eta_minutes !== null && `About ${cart.eta_minutes} min to `}
          {delivery_address}
        </p>
        <BillLines items={cart.items} total={cart.total} />

        {preview.warnings.map((warning) => (
          <p key={warning} className="mt-3 flex gap-2 rounded-md bg-turmeric-soft px-3 py-2">
            <Icon name="warning" />
            {warning}
          </p>
        ))}

        {state === "active" && (
          <>
            {needs_second_confirmation && (
              <p className="mt-3">
                You will pay <strong>{rupees(cart.total)}</strong>. Is that right?
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onReply(yes)}
                className="btn btn-primary grow-3 whitespace-nowrap"
              >
                {needs_second_confirmation ? yes : "Yes, place order"}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onReply("Not yet")}
                className="btn btn-quiet grow"
              >
                Not yet
              </button>
            </div>
          </>
        )}
        {state === "changed" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-ink-soft">Your cart or address changed after this.</p>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onReply("Show me the order summary")}
              className="btn btn-quiet"
            >
              Show new summary
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
