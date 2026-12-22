import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, useMoney, useUser } from "../hooks/index.js";
import { useSettingsQuery, useStockAlertMutation } from "../services/api.js";
import { useCartAdd, WishlistButton } from "./products.jsx";
import { Button, Field, Quantity } from "./ui.jsx";
import { DeliveryIcon, PaymentIcon, ReturnIcon } from "./icons.jsx";

/** For a sold-out product: one email when it can be ordered again. Signed in, one press is enough. */
function TellMe({ product, save }) {
  const user = useUser();
  const [ask, { data, isLoading }] = useStockAlertMutation();
  const form = useForm({ email: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await ask({ id: product._id, email: user ? undefined : form.values.email }).unwrap();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <div className="bg-sand p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-2xl leading-tight">Sold out for now</p>
          <p role="status" className="mt-1.5 text-ink-soft">{data ? data.message : user ? `We can email ${user.email} when it's back.` : "Leave your email address and we'll tell you when it's back."}</p>
        </div>
        {save}
      </div>
      {!data && (
        <form onSubmit={submit} noValidate className="mt-5 flex flex-wrap items-end gap-3">
          {!user && <Field label="Email address" type="email" autoComplete="email" className="grow basis-56" {...form.field("email")} />}
          <Button type="submit" busy={isLoading}>Tell me when it&apos;s back</Button>
        </form>
      )}
    </div>
  );
}

/** Quantity, cart and wishlist for one product, with what its stock allows. */
export function BuyBox({ product, buttonRef }) {
  const { inCart, left, add } = useCartAdd(product);
  const [quantity, setQuantity] = useState(1);
  useEffect(() => setQuantity(1), [product._id]);
  const save = <WishlistButton id={product._id} name={product.name} className="size-13! border border-ink/40" />;
  if (product.stock === 0) return <TellMe key={product._id} product={product} save={save} />;
  if (left <= 0) return <div className="flex items-center justify-between gap-4"><p>All {product.stock} we have are in <Link className="link" to="/cart">your cart</Link>.</p>{save}</div>;
  return (
    <>
      <div ref={buttonRef} className="flex items-center gap-3">
        <Quantity value={quantity} max={left} onChange={setQuantity} label="Quantity" />
        <Button onClick={() => { add(quantity); setQuantity(1); }} className="grow px-3!">Add to cart</Button>
        {save}
      </div>
      <p className="mt-4 flex items-center gap-2.5 text-sm">
        <span className={`size-2 rounded-full ${product.stock <= 5 ? "bg-clay" : "bg-forest"}`} aria-hidden="true" />
        {product.stock <= 5 ? `Only ${product.stock} left.` : "In stock."}{inCart > 0 && ` ${inCart} in your cart.`}
      </p>
    </>
  );
}

/** Delivery, returns and payment, as set in the admin area. */
export function Promises({ className = "" }) {
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  if (!settings) return null;
  const rows = [
    [DeliveryIcon, settings.freeShippingThreshold ? `Delivery ${money(settings.shippingFee)}, free from ${money(settings.freeShippingThreshold)}` : `Delivery ${money(settings.shippingFee)}`],
    [ReturnIcon, `Return it within ${settings.returnWindowDays} days`],
    settings.codEnabled && [PaymentIcon, "Pay in cash when it arrives"],
  ].filter(Boolean);
  return (
    <ul className={`grid gap-3 text-[0.95rem] ${className}`}>
      {rows.map(([Icon, text]) => <li key={text} className="flex items-center gap-3"><Icon size={36} weight={1.9} className="text-forest" /> {text}</li>)}
    </ul>
  );
}
