import { rupees } from "@/lib/format";
import type { Line } from "@/lib/types";

/** Dishes and total, set like a printed bill. */
export function BillLines({ items, total }: { items: Line[]; total: number }) {
  return (
    <>
      <ul className="space-y-1">
        {items.map((line) => (
          <li key={line.dish_id} className="flex items-baseline gap-2">
            <span className="w-7 shrink-0 text-ink-soft tabular-nums">{line.quantity} ×</span>
            <span className="min-w-0">{line.name}</span>
            <span className="leader" />
            <span className="tabular-nums">{rupees(line.line_total)}</span>
          </li>
        ))}
      </ul>
      <BillTotal total={total} />
    </>
  );
}

export function BillTotal({ total }: { total: number }) {
  return (
    <p className="mt-3 flex items-baseline justify-between border-t-2 border-ink pt-2 font-display text-xl font-bold">
      <span>Total</span>
      <span className="tabular-nums">{rupees(total)}</span>
    </p>
  );
}
