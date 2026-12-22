import { Check } from "lucide-react";
import { formatDate, statusLabel } from "./ui.jsx";

const STEPS = ["confirmed", "processing", "shipped", "delivered"];

export function OrderProgress({ order }) {
  if (order.status === "cancelled") return <p className="font-medium">This order was cancelled.</p>;
  const reached = STEPS.indexOf(order.status);
  const dateOf = (status) => order.statusHistory.find((h) => h.status === status)?.at;
  return (
    <>
      <ol className="grid gap-y-4 sm:grid-cols-4">
        {STEPS.map((step, i) => {
          const done = i <= reached;
          return (
            <li key={step} aria-current={i === reached ? "step" : undefined} className={`flex gap-3 border-l-2 pl-4 sm:block sm:border-l-0 sm:border-t-2 sm:pl-0 sm:pt-3 ${done ? "border-forest" : "border-ink/15 text-ink-soft"}`}>
              <span className="flex items-center gap-1.5 font-medium">
                {done && <Check size={17} strokeWidth={2} aria-hidden="true" className="text-forest" />}
                {statusLabel(step)}
                <span className="sr-only">{done ? "(done)" : "(not yet)"}</span>
              </span>
              {done && dateOf(step) && <span className="text-sm text-ink-soft">{formatDate(dateOf(step))}</span>}
            </li>
          );
        })}
      </ol>
      {order.tracking?.number && (
        <p className="mt-5">
          {order.tracking.carrier || "Tracking number"}: <strong>{order.tracking.number}</strong>
          {order.tracking.url && <> <a className="link ml-2" href={order.tracking.url} target="_blank" rel="noreferrer">Follow the parcel</a></>}
        </p>
      )}
    </>
  );
}
