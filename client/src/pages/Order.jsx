import { Printer, RotateCw } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import { DELIVERY_NAMES, Totals, workingDays } from "../components/cart.jsx";
import { OrderProgress } from "../components/OrderProgress.jsx";
import { ProductImage } from "../components/products.jsx";
import { Receipt } from "../components/Receipt.jsx";
import { Dialog } from "../components/Sheet.jsx";
import { Button, Failed, Field, formatDate, Loading, Status } from "../components/ui.jsx";
import { useForm, useMoney, useTitle } from "../hooks/index.js";
import { errorMessage, useCancelOrderMutation, useLazyProductsQuery, useOrderQuery, usePayOrderMutation, useRequestReturnMutation } from "../services/api.js";
import { itemAdded } from "../store/cartSlice.js";
import { panelOpened } from "../store/uiSlice.js";

const REASONS = [["damaged", "It arrived damaged"], ["wrong_item", "It's the wrong item"], ["not_as_described", "It isn't as described"], ["changed_mind", "I changed my mind"], ["other", "Something else"]];

function ReturnDialog({ order, returns, onClose }) {
  const [send, { isLoading }] = useRequestReturnMutation();
  const form = useForm({ reason: "", details: "" });
  const [picked, setPicked] = useState({});
  const returned = (id) => returns.filter((r) => r.status !== "rejected").flatMap((r) => r.items).filter((i) => i.orderItem === id).reduce((n, i) => n + i.quantity, 0);
  const submit = async (e) => {
    e.preventDefault();
    const items = Object.entries(picked).filter(([, q]) => q > 0).map(([orderItem, quantity]) => ({ orderItem, quantity }));
    if (!items.length) return form.setErrors({ items: "Choose at least one item." });
    if (!form.values.reason) return form.setErrors({ reason: "Choose a reason." });
    try {
      await send({ orderId: order._id, items, ...form.values }).unwrap();
      toast.success("Return requested. We'll email you our answer.");
      onClose();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <fieldset>
        <legend className="mb-2 font-medium">What are you returning?</legend>
        {order.items.map((item) => {
          const left = item.quantity - returned(item._id);
          return (
            <div key={item._id} className="flex min-h-12 items-center justify-between gap-4">
              <span id={`item-${item._id}`}>{item.name}{item.variantLabel && ` (${item.variantLabel})`}</span>
              {left > 0 ? (
                <select aria-labelledby={`item-${item._id}`} className="input w-auto!" value={picked[item._id] || 0} onChange={(e) => { setPicked({ ...picked, [item._id]: Number(e.target.value) }); form.setErrors({}); }}>
                  {Array.from({ length: left + 1 }, (_, n) => <option key={n} value={n}>{n || "Keep"}</option>)}
                </select>
              ) : <span className="text-sm text-ink-soft">Already requested</span>}
            </div>
          );
        })}
        {form.errors.items && <p role="alert" className="mt-1 text-sm font-medium text-bad">{form.errors.items}</p>}
      </fieldset>
      <Field label="Reason" as="select" {...form.field("reason")}>
        <option value="">Choose a reason</option>
        {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Field>
      <Field label="Details" optional as="textarea" rows={3} maxLength={1000} {...form.field("details")} />
      <Button type="submit" busy={isLoading}>Request return</Button>
    </form>
  );
}

/** Puts everything from an old order in the cart again, as far as it is still sold and in stock, at today's prices. */
function BuyAgain({ items }) {
  const dispatch = useDispatch();
  const cart = useSelector((s) => s.cart.items);
  const [find, { isFetching }] = useLazyProductsQuery();
  const press = async () => {
    try {
      const { products } = await find({ ids: [...new Set(items.map((i) => i.product))].sort().join(",") }).unwrap();
      let added = 0;
      let short = 0;
      for (const { product, variant = null, quantity } of items) {
        // For an option, the product's total stock is an upper limit; the cart then checks the option's own stock.
        const inCart = cart.filter((i) => i.product === product).reduce((sum, i) => sum + i.quantity, 0);
        const free = (products.find((p) => p._id === product)?.stock || 0) - inCart;
        const take = Math.max(0, Math.min(quantity, free));
        if (take) dispatch(itemAdded({ product, variant, quantity: take }));
        added += take;
        short += quantity - take;
      }
      if (!added) return toast("None of this can be added right now. It's sold out, or already in your cart.");
      dispatch(panelOpened("cart"));
      if (short) toast("Some of it is sold out or no longer sold, so we added what we have.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return <Button busy={isFetching} onClick={press} className="min-h-12! px-5!"><RotateCw size={17} strokeWidth={1.75} aria-hidden="true" />Buy again</Button>;
}

export default function Order() {
  const { id } = useParams();
  const money = useMoney();
  const { data, error, isLoading, refetch } = useOrderQuery(id, { refetchOnMountOrArgChange: true });
  const [cancel, { isLoading: cancelling }] = useCancelOrderMutation();
  const [pay, { isLoading: paying }] = usePayOrderMutation();
  const [dialog, setDialog] = useState("");
  useTitle(data ? `Order ${data.order.orderNumber}` : "Order");

  if (isLoading) return <Loading label="Loading order" />;
  if (error) return <Failed error={error} retry={refetch} />;
  const { order, returns, canCancel, canPay, returnUntil } = data;

  const onCancel = async () => {
    try {
      toast.success((await cancel(id).unwrap()).message);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setDialog("");
  };
  const onPay = async () => {
    try {
      window.location.assign((await pay({ orderId: id }).unwrap()).checkoutUrl);
    } catch (e) {
      toast.error(errorMessage(e));
      refetch();
    }
  };

  return (
    <div>
      <Link to="/account" className="link inline-flex min-h-11 items-center">All orders</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h1 className="text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Order {order.orderNumber}</h1>
          <p className="mt-2 text-ink-soft">Placed on {formatDate(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {order.status !== "pending" && <BuyAgain items={order.items} />}
          <Button variant="plain" onClick={() => window.print()} className="min-h-12! px-5!"><Printer size={17} strokeWidth={1.75} aria-hidden="true" />Print or save as PDF</Button>
        </div>
      </div>
      <Receipt order={order} />

      <div className="mt-8">
        {order.status === "pending" ? (
          <div className="bg-tint-ochre p-6">
            <p className="font-display text-xl">We're waiting for your payment.</p>
            <p className="mt-1">Your items are held for 30 minutes after ordering.</p>
            {canPay && <Button busy={paying} onClick={onPay} className="mt-4">Pay {money(order.total)}</Button>}
          </div>
        ) : <OrderProgress order={order} />}
        {["refunded", "partially_refunded"].includes(order.paymentStatus) && <p className="mt-5 font-medium">{order.paymentStatus === "refunded" ? "This order was fully refunded." : "Part of this order was refunded."}</p>}
      </div>

      <div className="mt-12 grid gap-x-12 gap-y-10 xl:grid-cols-[1fr_21rem]">
        <ul className="self-start border-t border-ink/15">
          {order.items.map((item) => (
            <li key={item._id} className="flex items-center gap-5 border-b border-ink/15 py-4">
              <div className="aspect-4/5 w-18 shrink-0 overflow-hidden bg-sand"><ProductImage image={{ url: item.image }} name="" /></div>
              <div className="grow">
                <p className="font-display text-lg leading-tight">{item.name}</p>
                {item.variantLabel && <p className="mt-0.5 text-sm">{item.variantLabel}</p>}
                <p className="mt-1 text-sm text-ink-soft">{item.quantity} × {money(item.unitPrice)}</p>
              </div>
              <p>{money(item.unitPrice * item.quantity)}</p>
            </li>
          ))}
        </ul>
        <div className="self-start bg-sand p-6">
          <Totals quote={order} />
          <p className="mt-4 text-sm">{order.paymentMethod === "cod" ? "Cash on delivery" : "Paid by card"}</p>
          <p className="mt-1 text-sm">{DELIVERY_NAMES[order.deliveryMethod || "standard"]}{order.deliveryDays?.max != null && `, usually ${workingDays(order.deliveryDays.min, order.deliveryDays.max)} once sent`}</p>
          <h2 className="mt-6 text-xl!">Delivery address</h2>
          <address className="mt-1.5 not-italic text-ink-soft">
            {order.shippingAddress.fullName}<br />{order.shippingAddress.address}<br />{order.shippingAddress.city} {order.shippingAddress.postalCode}<br />{order.shippingAddress.country}
          </address>
        </div>
      </div>

      {returns.length > 0 && (
        <section className="mt-14">
          <h2 className="text-3xl!">Returns</h2>
          <ul className="mt-5 grid gap-4">
            {returns.map((r) => (
              <li key={r._id} className="border-t border-ink/15 pt-4">
                <Status status={r.status} />
                <p className="mt-2">{r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
                <p className="text-sm text-ink-soft">Refund: {money(r.refundAmount)}. Requested on {formatDate(r.createdAt)}.</p>
                {r.staffNote && <p className="mt-1">{r.staffNote}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-4">
        {returnUntil && <Button variant="plain" onClick={() => setDialog("return")}>Request a return</Button>}
        {returnUntil && <span className="text-sm text-ink-soft">Possible until {formatDate(returnUntil)}</span>}
        {canCancel && <Button variant="plain" onClick={() => setDialog("cancel")}>Cancel order</Button>}
      </div>

      <Dialog open={dialog === "return"} onClose={() => setDialog("")} title="Request a return">
        <ReturnDialog order={order} returns={returns} onClose={() => setDialog("")} />
      </Dialog>
      <Dialog open={dialog === "cancel"} onClose={() => setDialog("")} title={`Cancel order ${order.orderNumber}?`}>
        <p>This can't be undone. {order.paymentStatus === "paid" && "We'll refund your payment."}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="danger" busy={cancelling} onClick={onCancel}>Cancel order</Button>
          <Button variant="plain" onClick={() => setDialog("")}>Keep order</Button>
        </div>
      </Dialog>
    </div>
  );
}
