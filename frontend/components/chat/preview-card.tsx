import { BillLines } from "@/components/bill-lines";
import { Icon } from "@/components/icon";
import type { PreviewState } from "@/lib/chat-state";
import { rupees } from "@/lib/format";
import type { Preview, SummaryTap } from "@/lib/types";

interface Props {
  preview: Preview;
  /** Ask only about a very high total. The summary follows after a yes. */
  onlyWarning: boolean;
  state: PreviewState;
  disabled: boolean;
  onReply: (message: string, button?: SummaryTap) => void;
}

/** An order waiting for a yes. A tap names this summary, so the server knows what was agreed. */
export function PreviewCard({ preview, onlyWarning, state, disabled, onReply }: Props) {
  const { cart, delivery_address, needs_second_confirmation } = preview;
  const asksAmount = needs_second_confirmation && !onlyWarning;
  const yes = onlyWarning
    ? "Yes, continue"
    : asksAmount
      ? `Yes, I agree to pay ${rupees(cart.total)}`
      : "Yes, place order";

  const tap = (answer: SummaryTap["answer"]) => ({
    answer,
    confirmation_id: preview.confirmation_id,
  });

  return (
    <div className="bill-shadow max-w-md">
      <section aria-label={onlyWarning ? "High total" : "Order summary"} className="bill rounded-t-md px-4 pt-4">
        {preview.warnings.length > 0 && (
          <div className="mb-4 space-y-2 rounded-md border-2 border-chilli bg-chilli-soft px-3 py-2.5 text-chilli">
            {preview.warnings.map((warning) => (
              <p key={warning} className="flex items-start gap-2 text-lg leading-snug font-bold">
                <Icon name="warning" className="mt-0.5 size-6 shrink-0" />
                {warning}
              </p>
            ))}
          </div>
        )}
        {onlyWarning ? (
          <p>
            {cart.items.map(({ quantity, name }) => `${quantity} × ${name}`).join(", ")} for{" "}
            <strong>{rupees(cart.total)}</strong>. Do you want to continue?
          </p>
        ) : (
          <>
            <h2 className="text-xl">{cart.restaurant_name}</h2>
            <p className="mb-3 text-ink-soft">
              {cart.eta_minutes !== null && `About ${cart.eta_minutes} min to `}
              {delivery_address}
            </p>
            <BillLines items={cart.items} total={cart.total} />
          </>
        )}

        {state === "active" && (
          <>
            {asksAmount && (
              <p className="mt-3">
                You will pay <strong>{rupees(cart.total)}</strong>. Is that right?
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onReply(yes, tap("yes"))}
                className="btn btn-primary grow-3 whitespace-nowrap"
              >
                {yes}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onReply("Not yet", tap("no"))}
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
