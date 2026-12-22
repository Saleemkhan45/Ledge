import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useMoney } from "../hooks/index.js";
import { useQuoteQuery, useSettingsQuery } from "../services/api.js";
import { couponSet, itemRemoved, lineKey, quantitySet, sameLine } from "../store/cartSlice.js";
import { savedForLater } from "../store/shelfSlice.js";
import { MovingList } from "./motion.jsx";
import { ProductImage } from "./products.jsx";
import { Button, Field, Quantity } from "./ui.jsx";

export const DELIVERY_NAMES = { standard: "Standard delivery", express: "Express delivery" };

/** "3 to 5 working days" */
export function workingDays(min, max) {
  if (max === 0) return "the same day";
  const last = `${max} working day${max === 1 ? "" : "s"}`;
  return min === max ? last : `${min} to ${last}`;
}

/** The cart as the server prices it, for a delivery method. While a change is being priced, the previous figures stay visible. */
export function useCartQuote(delivery = "standard") {
  const { items, couponCode } = useSelector((s) => s.cart);
  const token = useSelector((s) => Boolean(s.auth.token)); // per-customer coupon limits depend on who is asking
  const { data, currentData, error, isFetching, refetch } = useQuoteQuery({ items, couponCode: couponCode || undefined, delivery }, { skip: !items.length, refetchOnMountOrArgChange: true });
  return { items, quote: items.length ? data : null, isCurrent: Boolean(currentData) && !isFetching, error, isFetching, refetch, signedIn: token };
}

export function Totals({ quote }) {
  const money = useMoney();
  const rows = [
    ["Subtotal", money(quote.subtotal)],
    quote.discount > 0 && [`Discount${quote.coupon ? ` (${quote.coupon})` : ""}`, `−${money(quote.discount)}`],
    [(quote.delivery ?? quote.deliveryMethod) === "express" ? "Express delivery" : "Delivery", quote.shippingFee ? money(quote.shippingFee) : "Free"],
    quote.tax > 0 && ["Tax", money(quote.tax)],
  ].filter(Boolean);
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-1.5">
          <dt className="text-ink-soft">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-ink/15 pt-4">
        <dt className="font-medium">Total</dt>
        <dd className="font-display text-[1.75rem] leading-none">{money(quote.total)}</dd>
      </div>
    </dl>
  );
}

export function CouponForm({ quote }) {
  const dispatch = useDispatch();
  const applied = useSelector((s) => s.cart.couponCode);
  const [code, setCode] = useState(applied);
  if (quote.coupon) {
    return (
      <p className="flex items-center justify-between gap-3">
        <span>Code <strong className="font-semibold">{quote.coupon}</strong> is applied.</span>
        <button type="button" className="link min-h-11" onClick={() => { dispatch(couponSet("")); setCode(""); }}>Remove</button>
      </p>
    );
  }
  return (
    <form className="flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); dispatch(couponSet(code.trim().toUpperCase())); }}>
      <Field label="Discount code" className="grow" value={code} maxLength={30} autoComplete="off" onChange={(e) => setCode(e.target.value)} error={applied && code.trim().toUpperCase() === applied ? quote.couponError : undefined} />
      <Button type="submit" variant="plain" className="mt-8 px-5!">Apply</Button>
    </form>
  );
}

/** How close the cart is to free delivery. */
export function FreeDelivery({ quote }) {
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  const from = settings?.freeShippingThreshold;
  if (!from) return null;
  const spent = quote.subtotal - quote.discount;
  const missing = from - spent;
  const standardFee = quote.deliveryOptions?.[0]?.fee ?? quote.shippingFee;
  if (missing > 0 && !standardFee) return null;
  return (
    <div>
      <p className="text-[0.95rem]">{missing > 0 ? `${money(missing)} away from free delivery.` : "Delivery is free for this order."}</p>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-ink/12" aria-hidden="true">
        <div className="h-full origin-left bg-forest transition-transform duration-700 ease-soft" style={{ transform: `scaleX(${Math.min(1, spent / from)})` }} />
      </div>
    </div>
  );
}

/** Things that have left the range since they were added, or that got options since and need one chosen. */
export function GoneItems({ quote }) {
  const dispatch = useDispatch();
  const gone = quote.issues.filter((i) => i.code === "UNAVAILABLE");
  const choose = quote.issues.filter((i) => i.code === "CHOOSE_OPTION");
  if (!gone.length && !choose.length) return null;
  const remove = (list) => list.forEach((i) => dispatch(itemRemoved({ product: i.product, variant: i.variant })));
  return (
    <div role="alert" className="mb-6 grid gap-2 bg-tint-ochre p-4 sm:px-6">
      {gone.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{gone.length === 1 ? "One item is no longer sold." : `${gone.length} items are no longer sold.`}</p>
          <button type="button" className="link min-h-11" onClick={() => remove(gone)}>Remove from cart</button>
        </div>
      )}
      {choose.map((issue) => (
        <div key={issue.product} className="flex flex-wrap items-center justify-between gap-3">
          <p>{issue.message} It now comes in more than one, so it was left out.</p>
          <button type="button" className="link min-h-11" onClick={() => remove([issue])}>Remove from cart</button>
        </div>
      ))}
    </div>
  );
}

/** The products in the cart. `small` is for the panel at the side of the page. */
export function CartLines({ items, quote, small = false, ...props }) {
  const dispatch = useDispatch();
  const money = useMoney();
  return (
    <MovingList items={quote.lines} idOf={lineKey} itemClassName="border-b border-ink/12" {...props}>
      {(line) => {
        const id = { product: line.product, variant: line.variant };
        const issue = quote.issues.find((i) => sameLine(i, id));
        const quantity = items.find((i) => sameLine(i, id))?.quantity ?? line.quantity;
        const fullName = line.variantLabel ? `${line.name} (${line.variantLabel})` : line.name;
        return (
          <div className={`grid gap-x-4 ${small ? "grid-cols-[5.5rem_1fr] py-5" : "grid-cols-[6.5rem_1fr] py-7 sm:grid-cols-[9rem_1fr] sm:gap-x-8"}`}>
            <Link to={`/products/${line.slug}`} tabIndex={-1} aria-hidden="true" className="block aspect-4/5 self-start overflow-hidden bg-sand"><ProductImage image={{ url: line.image }} name="" /></Link>
            <div className="flex flex-col">
              <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
                <h3 className={small ? "text-lg!" : "text-xl! sm:text-2xl!"}><Link to={`/products/${line.slug}`} className="underline-offset-4 hover:underline">{line.name}</Link></h3>
                <p className="font-medium">{money(line.unitPrice * quantity)}</p>
              </div>
              {line.variantLabel && <p className="mt-0.5 text-sm">{line.variantLabel}</p>}
              {quantity > 1 && <p className="mt-0.5 text-sm text-ink-soft">{money(line.unitPrice)} each</p>}
              {issue && (
                <p role="alert" className="mt-1 text-sm font-medium text-bad">
                  {issue.message}{" "}
                  {issue.available > 0 && <button type="button" className="link" onClick={() => dispatch(quantitySet({ ...id, quantity: issue.available }))}>Change to {issue.available}</button>}
                </p>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-x-5 pt-3">
                <Quantity small={small} value={quantity} max={line.stock} label={`Quantity of ${fullName}`} onChange={(q) => dispatch(quantitySet({ ...id, quantity: q }))} />
                <button type="button" className="link min-h-11 text-sm" onClick={() => dispatch(itemRemoved(id))}>Remove<span className="sr-only"> {fullName}</span></button>
                {!small && <button type="button" className="link min-h-11 text-sm" onClick={() => { dispatch(savedForLater({ ...id, label: line.variantLabel, quantity })); dispatch(itemRemoved(id)); }}>Save for later<span className="sr-only">: {fullName}</span></button>}
              </div>
            </div>
          </div>
        );
      }}
    </MovingList>
  );
}
