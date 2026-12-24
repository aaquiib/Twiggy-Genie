import { BillLines } from "@/components/bill-lines";
import { Icon } from "@/components/icon";
import { clock, day, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";

const TILTS = ["-rotate-1", "rotate-1", "-rotate-[0.5deg]"];

/** Finished orders, hung from a rail like bills in a kitchen. Each one opens to show the full bill. */
export function PastBills({ orders }: { orders: Order[] }) {
  return (
    <section aria-labelledby="earlier-orders" className="min-w-0 flex-[2_1_20rem]">
      <h2 id="earlier-orders" className="mb-4 text-2xl">
        Earlier orders
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] items-start gap-y-4">
        {orders.map((order, index) => (
          <li key={order.order_id} className="border-t-[3px] border-wood px-2">
            <span
              aria-hidden="true"
              className="relative z-1 mx-auto -mt-2.5 -mb-2.5 block h-5.5 w-2.5 rounded-[3px] bg-stall"
            />
            <PastBill order={order} tilt={TILTS[index % TILTS.length]} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PastBill({ order, tilt }: { order: Order; tilt: string }) {
  const cancelled = order.status === "CANCELLED";
  const [first, ...others] = order.items;
  return (
    <div className={`bill-shadow origin-top ${tilt} has-[[open]]:rotate-0`}>
      <details className="group bill px-3.5 pt-4">
        <summary className="list-none leading-snug">
          <span className="flex items-start justify-between gap-2">
            <strong className="min-w-0">
              {first.name}
              {others.length > 0 && ` + ${others.length} more`}
            </strong>
            <Icon name="chevron" className="mt-0.5 size-5 transition-transform group-open:rotate-180" />
          </span>
          <span className="block">{order.restaurant_name}</span>
          <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 border-t-2 border-dotted border-edge pt-1.5">
            <strong className="tabular-nums">{rupees(order.total)}</strong>
            <span>
              {day(order.placed_at)},{" "}
              <span className={`font-semibold ${cancelled ? "text-chilli" : "text-leaf"}`}>
                {cancelled ? "Cancelled" : "Delivered"}
              </span>
            </span>
          </span>
        </summary>
        <div className="mt-3 border-t border-line pt-3">
          <BillLines items={order.items} total={order.total} />
          <p className="mt-2 text-ink-soft">
            Ordered at {clock(order.placed_at)}. Delivery address: {order.delivery_address}
          </p>
        </div>
      </details>
    </div>
  );
}
