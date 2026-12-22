import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AddressFields, emptyAddress } from "../components/AddressFields.jsx";
import { DELIVERY_NAMES, Totals, useCartQuote, workingDays } from "../components/cart.jsx";
import { ProductImage } from "../components/products.jsx";
import { Button, Empty, Failed, Field, Loading } from "../components/ui.jsx";
import { useForm, useMoney, useTitle } from "../hooks/index.js";
import { errorMessage, useCreateOrderMutation, useSettingsQuery } from "../services/api.js";
import { cartCleared } from "../store/cartSlice.js";

const pickAddress = ({ fullName, phone, address, city, postalCode, country }) => ({ fullName, phone, address, city, postalCode: postalCode || "", country });

const Step = ({ n, id, title, children }) => (
  <section aria-labelledby={id} className="grid gap-x-8 gap-y-6 border-t border-ink/15 py-9 sm:grid-cols-[2.5rem_1fr]">
    <h2 id={id} className="contents"><span className="font-display text-[1.75rem] leading-none text-ink-soft max-sm:hidden" aria-hidden="true">{n}</span><span className="text-[1.75rem] leading-none">{title}</span></h2>
    <div className="sm:col-start-2">{children}</div>
  </section>
);
const Page = ({ children }) => <div className="wrap pt-10 lg:pt-16">{children}</div>;

const REQUIRED = { fullName: "Enter the name for the parcel.", phone: "Enter a phone number for the courier.", address: "Enter the street address.", city: "Enter the city.", country: "Enter the country." };

/** Catches what is plainly missing before the order is sent. The server checks everything again. */
function findErrors({ email, ...address }, guest) {
  const errors = Object.fromEntries(Object.entries(REQUIRED).filter(([name]) => !address[name]?.trim()));
  if (guest && !/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = "Enter an email address like name@example.com.";
  return errors;
}

export default function Checkout() {
  useTitle("Checkout");
  const { user, ready } = useSelector((s) => s.auth);
  if (!ready) return <Page><Loading label="Checking your session" /></Page>;
  return <CheckoutForm key={user?.id || "guest"} user={user} />;
}

function CheckoutForm({ user }) {
  const money = useMoney();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();
  const { data: settings } = useSettingsQuery();
  const [delivery, setDelivery] = useState("standard");
  const { items, quote, error, isCurrent, refetch } = useCartQuote(delivery);
  // Express can be switched off while someone checks out; the price then shown is standard's, so the choice follows.
  useEffect(() => {
    if (quote?.delivery && isCurrent && quote.delivery !== delivery) setDelivery(quote.delivery);
  }, [quote?.delivery, isCurrent, delivery]);
  const [create, { isLoading }] = useCreateOrderMutation();
  const [leaving, setLeaving] = useState(false);

  const saved = user?.addresses || [];
  const start = saved.find((a) => a.isDefault) || saved[0];
  const [chosen, setChosen] = useState(start?._id || "new");
  const form = useForm({ email: "", note: "", ...(start ? pickAddress(start) : { ...emptyAddress, fullName: user?.name || "", phone: user?.phone || "" }) });
  const [method, setMethod] = useState("");
  const methods = [
    settings?.cardEnabled && ["stripe", "Card", "You'll pay on Stripe's secure page. We never see your card number."],
    settings?.codEnabled && ["cod", "Cash on delivery", "Pay the courier when your order arrives."],
  ].filter(Boolean);
  useEffect(() => {
    if (!method && methods.length) setMethod(methods[0][0]);
  }, [method, methods]);

  const { email, note, ...shippingAddress } = form.values;
  const payload = JSON.stringify({ items, couponCode: quote?.coupon || undefined, delivery, email: user ? undefined : email.trim(), shippingAddress, note, paymentMethod: method, expectedTotal: quote?.total });
  // The same order keeps the same key, so pressing the button again after a lost connection can't order twice.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const idempotencyKey = useMemo(() => crypto.randomUUID(), [payload]);

  if (leaving) return <Page><Loading label="Opening the next step" /></Page>;
  if (!items.length) return <Page><Empty title="Your cart is empty" to="/products" action="Shop all"><p>Add something first, then come back to check out.</p></Empty></Page>;
  if (error && !quote) return <Page><Failed error={error} retry={refetch} /></Page>;
  if (!quote || !settings) return <Page><Loading label="Loading checkout" /></Page>;
  if (quote.issues.length) return <Page><Empty title="Your cart needs a look" to="/cart" action="Review your cart"><p>{quote.issues[0].message}</p></Empty></Page>;

  const submit = async (e) => {
    e.preventDefault();
    const missing = findErrors(form.values, !user);
    if (Object.keys(missing).length) {
      if (Object.keys(missing).some((name) => name !== "email")) setChosen("new");
      return form.showErrors(missing);
    }
    try {
      const { order, checkoutUrl } = await create({ ...JSON.parse(payload), idempotencyKey }).unwrap();
      setLeaving(true);
      sessionStorage.setItem("last-order", JSON.stringify({ id: user ? order.id : null, orderNumber: order.orderNumber, email: user?.email || email.trim() }));
      // A guest going to pay keeps the cart until payment succeeds, in case they turn back.
      if (user || !checkoutUrl) dispatch(cartCleared());
      if (checkoutUrl) window.location.assign(checkoutUrl);
      else navigate(`/checkout/done?order=${order.orderNumber}`, { replace: true });
    } catch (err) {
      if (err?.data?.code === "CART_CHANGED" || err?.data?.code === "OUT_OF_STOCK" || err?.data?.code === "COUPON") {
        toast.error(errorMessage(err));
        refetch();
      } else {
        if (err?.data?.details?.some((d) => d.field?.startsWith("shippingAddress."))) setChosen("new");
        form.fail(err, "shippingAddress.");
      }
    }
  };

  const choose = (id) => {
    setChosen(id);
    const address = saved.find((a) => a._id === id);
    form.setValues((v) => ({ ...v, ...(address ? pickAddress(address) : emptyAddress) }));
    form.setErrors({});
  };

  return (
    <Page>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 lg:mb-14">
        <h1>Checkout</h1>
        <Link to="/cart" className="link inline-flex min-h-11 items-center">Back to your cart</Link>
      </div>
      <form onSubmit={submit} noValidate className="grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_24rem]">
        <div className="border-b border-ink/15">
          <Step n={1} id="contact" title="Your details">
            {user ? (
              <p>Updates about this order go to <strong className="font-semibold">{user.email}</strong>.</p>
            ) : (
              <>
                <p className="mb-5 max-w-prose text-ink-soft">Have an account? <Link to="/login" state={{ from: location }} className="link text-ink">Sign in</Link> to use your saved addresses. You can also continue as a guest.</p>
                <Field label="Email address" type="email" autoComplete="email" hint={settings?.emailEnabled ? "For your confirmation and delivery updates." : "You need it to follow your order."} className="max-w-xl" {...form.field("email")} />
              </>
            )}
          </Step>

          <Step n={2} id="address" title="Delivery address">
            {saved.length > 0 && (
              <div role="radiogroup" aria-labelledby="address" className="mb-6 grid max-w-xl gap-2.5">
                {[...saved, { _id: "new" }].map((a) => (
                  <label key={a._id} className="choice">
                    <input type="radio" name="address" checked={chosen === a._id} onChange={() => choose(a._id)} className="mt-1 size-4.5 shrink-0 accent-forest" />
                    <span>{a._id === "new" ? "Use another address" : <><span className="font-medium">{a.label || a.fullName}</span><br /><span className="text-ink-soft">{a.address}, {a.city} {a.postalCode}, {a.country}</span></>}</span>
                  </label>
                ))}
              </div>
            )}
            {chosen === "new" && <AddressFields form={form} />}
            <Field label="Note for the courier" optional as="textarea" rows={2} maxLength={500} className="mt-5 max-w-xl" {...form.field("note")} />
          </Step>

          <Step n={3} id="delivery" title="Delivery">
            <div role="radiogroup" aria-labelledby="delivery" className="grid max-w-xl gap-2.5">
              {(quote.deliveryOptions || []).map((option) => (
                <label key={option.id} className="choice">
                  <input type="radio" name="delivery" value={option.id} checked={delivery === option.id} onChange={() => setDelivery(option.id)} className="mt-1 size-4.5 shrink-0 accent-forest" />
                  <span className="grow">
                    <span className="font-medium">{DELIVERY_NAMES[option.id]}</span><br />
                    <span className="text-ink-soft">Usually takes {workingDays(option.minDays, option.maxDays)} once sent. You can follow the parcel on the way.</span>
                  </span>
                  <span>{option.fee ? money(option.fee) : "Free"}</span>
                </label>
              ))}
            </div>
          </Step>

          <Step n={4} id="payment" title="Payment">
            {methods.length === 0 && <p role="alert" className="text-bad">No payment method is available right now. Please contact us to order.</p>}
            <div role="radiogroup" aria-labelledby="payment" className="grid max-w-xl gap-2.5">
              {methods.map(([value, label, text]) => (
                <label key={value} className="choice">
                  <input type="radio" name="method" checked={method === value} onChange={() => setMethod(value)} className="mt-1 size-4.5 shrink-0 accent-forest" />
                  <span><span className="font-medium">{label}</span><br /><span className="text-ink-soft">{text}</span></span>
                </label>
              ))}
            </div>
          </Step>
        </div>

        <section aria-label="Your order" className="self-start bg-sand p-6 sm:p-8 lg:sticky lg:top-26">
          <h2 className="mb-5 text-[1.75rem]!">Your order</h2>
          <ul className="mb-5 grid gap-4 border-b border-ink/12 pb-6">
            {quote.lines.map((line) => (
              <li key={`${line.product}:${line.variant || ""}`} className="flex items-center gap-4">
                <span className="block aspect-4/5 w-14 shrink-0 overflow-hidden bg-ivory"><ProductImage image={{ url: line.image }} name="" /></span>
                <span className="min-w-0 grow leading-snug">{line.name}{line.variantLabel && <span className="block text-sm">{line.variantLabel}</span>}<span className="block text-sm text-ink-soft">{line.quantity} × {money(line.unitPrice)}</span></span>
                <span>{money(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <Totals quote={quote} />
          <Button type="submit" busy={isLoading} disabled={!isCurrent || !method} className="mt-7 w-full">
            {method === "stripe" ? `Pay ${money(quote.total)}` : "Place order"}
          </Button>
          <p className="mt-4 text-sm text-ink-soft">By ordering you accept our <Link to="/terms" className="link text-ink">terms of sale</Link>.</p>
        </section>
      </form>
    </Page>
  );
}
