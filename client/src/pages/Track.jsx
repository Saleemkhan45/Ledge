import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { OrderProgress } from "../components/OrderProgress.jsx";
import { Button, Failed, Field, Loading } from "../components/ui.jsx";
import { useForm, useMoney, useTitle } from "../hooks/index.js";
import { useSettingsQuery, useTrackOrderMutation } from "../services/api.js";
import { cartCleared } from "../store/cartSlice.js";

const lastOrder = () => {
  try {
    return JSON.parse(sessionStorage.getItem("last-order"));
  } catch {
    return null;
  }
};

const Items = ({ order }) => (
  <ul className="mt-8 grid gap-1 border-t border-ink/15 pt-6">
    {order.items.map((item, i) => <li key={i}>{item.quantity} × {item.name}{item.variantLabel && ` (${item.variantLabel})`}</li>)}
  </ul>
);

export function Track() {
  useTitle("Track an order");
  const [params] = useSearchParams();
  const [track, { data, isLoading }] = useTrackOrderMutation();
  const form = useForm({ orderNumber: params.get("order") || "", email: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await track(form.values).unwrap();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <div className="wrap max-w-5xl! pt-10 lg:pt-16">
      <h1>Track an order</h1>
      <p className="mt-5 max-w-prose text-lg text-ink-soft">Enter your order number and the email address you ordered with. No account needed.</p>
      <form onSubmit={submit} noValidate className="mt-10 grid items-start gap-4 bg-sand p-6 sm:grid-cols-[1fr_1fr_auto] sm:p-8">
        <Field label="Order number" autoComplete="off" autoCapitalize="characters" {...form.field("orderNumber")} />
        <Field label="Email address" type="email" autoComplete="email" {...form.field("email")} />
        <Button type="submit" busy={isLoading} className="sm:mt-8">Find order</Button>
      </form>
      {data && (
        <section className="mt-14" aria-live="polite">
          <h2 className="mb-8">Order {data.order.orderNumber}</h2>
          {data.order.status === "pending" ? <p>We're waiting for this order's payment.</p> : <OrderProgress order={data.order} />}
          <Items order={data.order} />
        </section>
      )}
    </div>
  );
}

/** Where checkout ends. It asks the server what happened and never trusts the address it was opened with. */
export function Done() {
  const [params] = useSearchParams();
  const dispatch = useDispatch();
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  const [last] = useState(lastOrder);
  const [track] = useTrackOrderMutation();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [slow, setSlow] = useState(false);
  const orderNumber = params.get("order") || "";
  const cancelled = params.get("payment") === "cancelled";
  const mine = last?.orderNumber === orderNumber ? last : null;

  useEffect(() => {
    if (!mine || cancelled) return undefined;
    let timer;
    let tries = 0;
    let stopped = false;
    const check = async () => {
      try {
        const result = await track({ orderNumber, email: mine.email }).unwrap();
        if (stopped) return;
        setOrder(result.order);
        if (result.order.status === "pending" && (tries += 1) < 8) timer = setTimeout(check, 2500);
        else if (result.order.status === "pending") setSlow(true);
        else if (result.order.status !== "cancelled") dispatch(cartCleared());
      } catch (e) {
        if (!stopped) setError(e);
      }
    };
    check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [mine, cancelled, orderNumber, track, dispatch]);

  const confirmed = order && !["pending", "cancelled"].includes(order.status);
  const title = cancelled ? "Payment not finished" : confirmed ? "Thank you, your order is confirmed" : "Checking your order";
  useTitle(title);

  if (!mine) {
    return (
      <div className="wrap max-w-5xl! pt-16 lg:pt-28">
        <h1>Looking for your order?</h1>
        <p className="mt-3">Find it with your order number and email address.</p>
        <Link to={`/track?order=${encodeURIComponent(orderNumber)}`} className="btn btn-primary mt-6">Track an order</Link>
      </div>
    );
  }
  const orderLink = mine.id && <Link to={`/account/orders/${mine.id}`} className="btn btn-primary">{cancelled || slow ? "Open your order" : "View your order"}</Link>;

  return (
    <div className="wrap max-w-5xl! pt-16 lg:pt-28">
      <h1>{title}</h1>
      {cancelled ? (
        <>
          <p className="mt-6 max-w-prose text-lg">You left the payment page, so nothing was charged. {mine.id ? "You can still pay from your order page for the next 30 minutes." : "Your cart is still here if you want to try again."}</p>
          <div className="mt-6">{orderLink || <Link to="/cart" className="btn btn-primary">Back to your cart</Link>}</div>
        </>
      ) : error ? (
        <div className="mt-8"><Failed error={error} /></div>
      ) : confirmed ? (
        <>
          <p className="mt-6 max-w-prose text-lg">
            Order <strong>{order.orderNumber}</strong>, {money(order.total)}. {settings?.emailEnabled ? `We've sent the details to ${mine.email}.` : "Keep this number: you need it to follow the order."}
          </p>
          <div className="mt-10"><OrderProgress order={order} /></div>
          <Items order={order} />
          <div className="mt-10 flex flex-wrap gap-3">
            {orderLink}
            <Link to="/products" className="btn btn-plain">Keep shopping</Link>
          </div>
        </>
      ) : order?.status === "cancelled" ? (
        <p className="mt-6 max-w-prose text-lg">This order was cancelled because the payment didn't go through. You can order again from your cart.</p>
      ) : slow ? (
        <>
          <p className="mt-6 max-w-prose text-lg">Your bank is taking longer than usual. {settings?.emailEnabled ? `We'll email ${mine.email} as soon as the payment is confirmed.` : `Look up order ${orderNumber} again in a few minutes.`} There's no need to pay again.</p>
          <div className="mt-6">{orderLink}</div>
        </>
      ) : (
        <div className="mt-8"><Loading label="Waiting for the payment to be confirmed" rows={2} /></div>
      )}
    </div>
  );
}
