import { useEffect, useMemo, useState } from "react";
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

const matches = (variant, values) => values.every((v, i) => v === undefined || variant.values[i] === v);

/**
 * The chosen colour, size and so on of a product with options. It starts on the first combination in stock,
 * and a new choice keeps the others where it can, moving them only to reach a combination that exists.
 */
export function useVariant(product) {
  const variants = useMemo(() => product?.variants || [], [product]);
  const start = () => (variants.find((v) => v.stock > 0) || variants[0])?.values || [];
  const [values, setValues] = useState(start);
  useEffect(() => setValues(start()), [product?._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const variant = variants.find((v) => matches(v, values) && v.values.length === values.length) || null;
  const choose = (index, value) => {
    const wanted = values.map((v, i) => (i === index ? value : v));
    const fits = variants.filter((v) => v.values[index] === value);
    const best = fits.find((v) => matches(v, wanted) && v.stock > 0) || fits.find((v) => matches(v, wanted)) || fits.find((v) => v.stock > 0) || fits[0];
    if (best) setValues(best.values);
  };
  return { variant, values, choose };
}

/** One row of choices per option. A choice that doesn't exist with the others is greyed out; a sold-out one is crossed out but can still be chosen. */
function OptionPicker({ product, values, choose }) {
  return (
    <div className="mb-6 grid gap-5">
      {product.options.map((option, index) => (
        <fieldset key={option.name}>
          <legend className="mb-2.5">{option.name}: <span className="font-medium">{values[index]}</span></legend>
          <div className="flex flex-wrap gap-2">
            {option.values.map((value) => {
              const others = values.map((v, i) => (i === index ? value : v));
              const exact = product.variants.find((v) => v.values.every((w, i) => w === others[i]));
              const any = product.variants.filter((v) => v.values[index] === value);
              const soldOut = exact ? exact.stock === 0 : any.every((v) => v.stock === 0);
              return (
                <label key={value} className={`chip ${!any.length ? "pointer-events-none opacity-40" : ""}`}>
                  <input type="radio" className="sr-only" name={`${product._id}-${option.name}`} value={value} checked={values[index] === value} disabled={!any.length} onChange={() => choose(index, value)} />
                  <span className={soldOut ? "line-through decoration-ink-soft" : ""}>{value}</span>
                  {soldOut && <span className="sr-only"> (sold out)</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

/** Quantity, cart and wishlist for one product, with what its stock allows. `choice` comes from useVariant. */
export function BuyBox({ product, choice, buttonRef }) {
  const variant = choice?.variant || null;
  const { inCart, left, add } = useCartAdd(product, variant);
  const [quantity, setQuantity] = useState(1);
  useEffect(() => setQuantity(1), [product._id, variant?._id]);
  const save = <WishlistButton id={product._id} name={product.name} className="size-13! border border-ink/40" />;
  const picker = product.options?.length > 0 && choice && <OptionPicker product={product} values={choice.values} choose={choice.choose} />;
  const stock = variant ? variant.stock : product.stock;
  if (product.stock === 0) return <>{picker}<TellMe key={product._id} product={product} save={save} /></>;
  if (product.options?.length && !variant) return <>{picker}<p className="text-ink-soft">Choose {product.options.map((o) => o.name.toLowerCase()).join(" and ")}.</p></>;
  if (stock === 0) return <>{picker}<div className="flex items-center justify-between gap-4"><p>This one is sold out for now. The crossed-out choices are too; the others are in stock.</p>{save}</div></>;
  if (left <= 0) return <>{picker}<div className="flex items-center justify-between gap-4"><p>All {stock} we have are in <Link className="link" to="/cart">your cart</Link>.</p>{save}</div></>;
  return (
    <>
      {picker}
      <div ref={buttonRef} className="flex items-center gap-3">
        <Quantity value={quantity} max={left} onChange={setQuantity} label="Quantity" />
        <Button onClick={() => { add(quantity); setQuantity(1); }} className="grow px-3!">Add to cart</Button>
        {save}
      </div>
      <p className="mt-4 flex items-center gap-2.5 text-sm">
        <span className={`size-2 rounded-full ${stock <= 5 ? "bg-clay" : "bg-forest"}`} aria-hidden="true" />
        {stock <= 5 ? `Only ${stock} left.` : "In stock."}{inCart > 0 && ` ${inCart} in your cart.`}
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
