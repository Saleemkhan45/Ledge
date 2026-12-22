import { Check as Tick, Mail, MapPin, Phone, Printer, Truck } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button, Check, Confirm, Dialog, Facts, Field, Filters, formatDate, formatTime, Initials, label, Lead, METHODS, Page, Pages, Panel, Picture, Ready, REASONS, Status, Table } from "../components/ui.jsx";
import { Invoice } from "../components/Invoice.jsx";
import { useAction, useCan, useFilters, useForm, useMoney } from "../hooks.js";
import { useReadQuery } from "../services/api.js";

const PAYMENT = ["pending", "paid", "failed", "partially_refunded", "refunded"].map((s) => [s, label(s)]);

export function Orders() {
  const money = useMoney();
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/orders", ...filters }, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  return (
    <Page title="Orders">
      <Filters filters={filters} set={set} search="Order number, email or name"
        tabs={{ name: "status", label: "Status", options: ["confirmed", "processing", "shipped", "delivered", "cancelled", "pending"].map((s) => [s, s === "pending" ? "Waiting for payment" : label(s)]) }}
        selects={[{ name: "paymentStatus", label: "Payment", options: PAYMENT }]} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Orders" rows={data.orders} empty="No orders match. Try another status or clear the filters." to={(o) => `/orders/${o._id}`} columns={[
              { head: "Order", cell: (o) => <Lead to={`/orders/${o._id}`} title={o.orderNumber}>{formatTime(o.createdAt)}{o.deliveryMethod === "express" && <span className="block font-medium text-ink">Express delivery</span>}</Lead> },
              { head: "Customer", cell: (o) => <Lead title={o.shippingAddress.fullName}>{o.email}</Lead> },
              { head: "Status", cell: (o) => <Status status={o.status} /> },
              { head: "Payment", cell: (o) => <><Status status={o.paymentStatus} /><span className="mt-0.5 block text-sm text-ink-soft">{METHODS[o.paymentMethod]}</span></> },
              { head: "Items", right: true, minor: true, cell: (o) => o.items.reduce((n, i) => n + i.quantity, 0) },
              { head: "Total", right: true, cell: (o) => money(o.total) },
            ]} />
            <Pages data={data} one="order" many="orders" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

function ShipForm({ order, onDone }) {
  const [run, busy] = useAction();
  const form = useForm({ "tracking.carrier": "", "tracking.number": "", "tracking.url": "" });
  const submit = async (e) => {
    e.preventDefault();
    const v = form.values;
    const body = { status: "shipped", tracking: { carrier: v["tracking.carrier"], number: v["tracking.number"], url: v["tracking.url"] } };
    if (await run({ url: `/admin/orders/${order._id}/status`, method: "PATCH", body }, "Marked as shipped. The customer has been told.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <Field label="Carrier" {...form.field("tracking.carrier")} maxLength={60} />
      <Field label="Tracking number" {...form.field("tracking.number")} maxLength={80} />
      <Field label="Tracking link" optional type="url" placeholder="https://…" {...form.field("tracking.url")} />
      <Button type="submit" busy={busy}>Mark as shipped</Button>
    </form>
  );
}

function RefundForm({ order, payment, onDone }) {
  const money = useMoney();
  const [run, busy] = useAction();
  const left = payment.amount - payment.refundedAmount;
  const form = useForm({ amount: money.toText(left), reason: "" });
  // One key per open form: pressing the button again finishes the same refund.
  const key = useMemo(() => crypto.randomUUID(), []);
  const amount = money.toMinor(form.values.amount);
  const submit = async (e) => {
    e.preventDefault();
    if (!amount || amount > left) return form.showErrors({ amount: `Enter an amount up to ${money(left)}.` });
    if (await run({ url: `/admin/orders/${order._id}/refund`, body: { amount, reason: form.values.reason, key } }, "Refund made.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <p>{payment.provider === "stripe" ? "The money goes back to the customer's card. This can't be undone." : "This records a refund you give in cash or by transfer. No money moves by itself."}</p>
      <Field label={`Amount (${money.currency})`} inputMode="decimal" hint={`Up to ${money(left)} can be refunded.`} {...form.field("amount")} />
      <Field label="Reason" hint="Only staff see this." {...form.field("reason")} maxLength={300} />
      <Button type="submit" variant="danger" busy={busy}>Refund {amount ? money(amount) : ""}</Button>
    </form>
  );
}

const ACTION = { processing: "Start packing", shipped: "Mark as shipped", delivered: "Mark as delivered", confirmed: "Confirm order" };
const HAPPENED = { pending: "Placed, waiting for payment", confirmed: "Confirmed", processing: "Being packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };

/** How far the order is, with the moment each step was reached. */
function Progress({ order }) {
  const steps = ["confirmed", "processing", "shipped", "delivered"];
  const at = steps.indexOf(order.status);
  if (at < 0) return null;
  return (
    <ol className="panel mb-5 grid gap-x-1.5 gap-y-3 p-5 sm:grid-cols-4 sm:px-6">
      {steps.map((s, i) => {
        const when = order.statusHistory.findLast((h) => h.status === s)?.at;
        return (
          <li key={s} aria-current={i === at ? "step" : undefined} className={`flex items-baseline gap-3 sm:block sm:border-t-2 sm:pt-3 ${i <= at ? "sm:border-forest" : "text-ink-soft sm:border-line"}`}>
            <span className="flex items-center gap-2 font-medium">{i <= at ? <Tick size={16} strokeWidth={2} aria-hidden="true" className="text-forest" /> : <span className="flex size-4 items-center justify-center"><span className="size-1.5 rounded-full bg-ink/25" /></span>}{HAPPENED[s]}</span>
            <span className="text-sm text-ink-soft sm:ml-6 sm:block">{i <= at && when ? formatTime(when) : i === at + 1 ? "Next" : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

const Line = ({ icon: Icon, children }) => <div className="flex gap-3"><Icon size={17} strokeWidth={1.75} aria-hidden="true" className="mt-0.75 shrink-0 text-ink-soft" /><div className="min-w-0 wrap-anywhere">{children}</div></div>;

export function Order() {
  const { id } = useParams();
  const money = useMoney();
  const can = useCan();
  const query = useReadQuery({ url: `/admin/orders/${id}` });
  const [run, busy] = useAction();
  const [dialog, setDialog] = useState("");
  const [ask, setAsk] = useState(null);
  const close = () => setDialog("");
  const move = (body, message) => run({ url: `/admin/orders/${id}/status`, method: "PATCH", body }, message);

  return (
    <Ready query={query}>
      {({ order, payment, returns, seller, nextStatuses }) => {
        const refundable = payment && ["paid", "partially_refunded"].includes(payment.status) && can("refunds.create");
        const next = nextStatuses.find((s) => s !== "cancelled");
        const advance = () => {
          if (next === "shipped") return setDialog("ship");
          if (next === "delivered" && order.paymentMethod === "cod") {
            return setAsk({ title: "Was the cash collected?", text: `Marking this as delivered also records ${money(order.total)} as paid.`, action: "Mark as delivered", safe: true, onYes: async () => { await move({ status: next }, "Marked as delivered."); setAsk(null); } });
          }
          return move({ status: next }, "Order updated.");
        };
        const cancel = () => setAsk({
          title: `Cancel ${order.orderNumber}?`,
          text: `Its items go back into stock and the customer is told.${payment?.status === "paid" ? " The payment isn't refunded by itself. Do that next." : ""}`,
          action: "Cancel order",
          onYes: async () => { await move({ status: "cancelled" }, "Order cancelled."); setAsk(null); },
        });
        return (
          <Page back={["/orders", "All orders"]} title={`Order ${order.orderNumber}`} intro={`Placed on ${formatTime(order.createdAt)}`} status={<span className="flex flex-wrap gap-2"><Status status={order.status} /><Status status={order.paymentStatus} /></span>} actions={
            <>
              <Button variant="plain" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Print invoice</Button>
              {can("orders.update") && nextStatuses.includes("cancelled") && can("orders.cancel") && <Button variant="plain" onClick={cancel}>Cancel order</Button>}
              {can("orders.update") && next && <Button busy={busy} onClick={advance}>{ACTION[next]}</Button>}
            </>
          }>
            <Invoice order={order} payment={payment} seller={seller} />
            <Progress order={order} />
            {order.status === "pending" && <p className="mb-5 rounded-ui bg-tint-ochre p-5">Waiting for the customer's card payment. The order confirms itself when Stripe reports the money, or cancels if it isn't paid in about 30 minutes.</p>}
            <div className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
              <div className="grid gap-5">
                <Panel title="Items">
                  {/* The columns follow the panel's own width, which is much narrower than the screen beside the customer details. */}
                  <ul className="@container divide-y divide-line border-y border-line">
                    {order.items.map((i) => (
                      <li key={i._id} className="grid grid-cols-[3rem_1fr_auto] items-center gap-x-4 py-3.5 @lg:grid-cols-[3rem_1fr_auto_7rem]">
                        <Picture url={i.image} className="w-12 @max-lg:row-span-2 @max-lg:self-start" />
                        <span className="min-w-0 wrap-break-word"><span className="font-medium">{i.name}</span>{i.variantLabel && <span className="block">{i.variantLabel}</span>}<span className="block text-sm text-ink-soft">{i.sku}</span></span>
                        <span className="text-ink-soft @max-lg:col-start-2 @max-lg:row-start-2">{i.quantity} × {money(i.unitPrice)}</span>
                        <span className="text-right font-medium @max-lg:col-start-3 @max-lg:row-start-1">{money(i.quantity * i.unitPrice)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="ml-auto mt-4 max-w-72">
                    <Facts rows={[
                      ["Items", money(order.subtotal)],
                      order.discount > 0 && [`Discount (${order.coupon})`, `−${money(order.discount)}`],
                      [order.deliveryMethod === "express" ? "Express delivery" : "Standard delivery", order.shippingFee ? money(order.shippingFee) : "Free"],
                      order.tax > 0 && ["Tax", money(order.tax)],
                    ]} />
                    <p className="mt-3 flex items-baseline justify-between border-t border-ink pt-3"><span>Total</span><span className="font-display text-2xl leading-none">{money(order.total)}</span></p>
                  </div>
                </Panel>
                {returns.length > 0 && (
                  <Panel title="Returns">
                    <ul className="divide-y divide-line border-t border-line">{returns.map((r) => <li key={r._id} className="flex items-center justify-between gap-4 py-3 last:pb-0"><Link className="link" to={`/returns/${r._id}`}>{r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</Link><Status status={r.status} /></li>)}</ul>
                  </Panel>
                )}
                <Panel title="History">
                  <ol>
                    {order.statusHistory.toReversed().map((h, i, all) => (
                      <li key={h.at + h.status} className={`relative pl-6 ${i < all.length - 1 ? "pb-4 before:absolute before:bottom-[-0.4rem] before:left-[0.28rem] before:top-3 before:w-px before:bg-line" : ""}`}>
                        <span aria-hidden="true" className={`absolute left-0 top-1.75 size-2.5 rounded-full border-2 ${i ? "border-ink/25 bg-white" : "border-forest bg-forest"}`} />
                        <span className="flex flex-wrap items-baseline justify-between gap-x-4"><span className={i ? "" : "font-medium"}>{HAPPENED[h.status] || label(h.status)}</span><span className="text-sm text-ink-soft">{formatTime(h.at)}</span></span>
                        {h.note && <span className="block text-sm text-ink-soft">{h.note}</span>}
                      </li>
                    ))}
                  </ol>
                </Panel>
              </div>
              <div className="grid gap-5">
                <Panel title="Customer">
                  <div className="flex items-center gap-3.5">
                    <Initials name={order.user?.name || order.shippingAddress.fullName} />
                    <div className="min-w-0">
                      <p className="font-medium">{order.user && can("customers.read") ? <Link className="underline-offset-4 hover:underline" to={`/customers/${order.user._id}`}>{order.user.name}</Link> : order.user?.name || order.shippingAddress.fullName}</p>
                      <p className="text-sm text-ink-soft">{order.user ? "Has an account" : "Ordered as a guest"}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-2 border-t border-line pt-4">
                    <Line icon={Mail}><a className="underline-offset-4 hover:underline" href={`mailto:${order.email}`}>{order.email}</a></Line>
                    <Line icon={Phone}><a className="underline-offset-4 hover:underline" href={`tel:${order.shippingAddress.phone.replace(/[^+\d]/g, "")}`}>{order.shippingAddress.phone}</a></Line>
                  </div>
                </Panel>
                <Panel title="Delivery">
                  <div className="grid gap-3">
                    <Line icon={MapPin}><address className="not-italic">{order.shippingAddress.fullName}<br />{order.shippingAddress.address}<br />{order.shippingAddress.city} {order.shippingAddress.postalCode}<br />{order.shippingAddress.country}</address></Line>
                    {order.tracking?.number && <Line icon={Truck}>{order.tracking.carrier}: {order.tracking.url ? <a className="link" href={order.tracking.url} target="_blank" rel="noreferrer">{order.tracking.number}</a> : order.tracking.number}</Line>}
                  </div>
                  {order.note && <p className="mt-4 rounded-ui bg-tint-ochre p-3.5"><span className="block text-sm text-ink-soft">Note from the customer</span>{order.note}</p>}
                </Panel>
                {payment && (
                  <Panel title="Payment">
                    <Facts rows={[["Method", METHODS[payment.provider]], ["Amount", money(payment.amount)], payment.paidAt && ["Paid on", formatDate(payment.paidAt)], payment.refundedAmount > 0 && ["Refunded", money(payment.refundedAmount)]]} />
                    {payment.refunds.map((r) => <p key={r._id} className="mt-3 border-t border-line pt-3 text-sm">{money(r.amount)} on {formatDate(r.at)}{r.by?.name && ` by ${r.by.name}`}. {r.reason}{r.status === "pending" && <strong className="font-medium text-bad"> Not finished: check Stripe.</strong>}</p>)}
                    {refundable && <Button variant="plain" className="mt-5 w-full" onClick={() => setDialog("refund")}>Refund</Button>}
                  </Panel>
                )}
              </div>
            </div>
            <Dialog open={dialog === "ship"} onClose={close} title="Ship this order"><ShipForm order={order} onDone={close} /></Dialog>
            <Dialog open={dialog === "refund"} onClose={close} title={`Refund ${order.orderNumber}`}><RefundForm order={order} payment={payment} onDone={close} /></Dialog>
            <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
          </Page>
        );
      }}
    </Ready>
  );
}

export function Returns() {
  const money = useMoney();
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/returns", ...filters });
  return (
    <Page title="Returns">
      <Filters filters={filters} set={set} tabs={{ name: "status", label: "Status", options: ["requested", "approved", "received", "refunded", "rejected"].map((s) => [s, label(s)]) }} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Returns" rows={data.returns} empty="No returns here." to={(r) => `/returns/${r._id}`} columns={[
              { head: "Return", cell: (r) => <Lead to={`/returns/${r._id}`} title={r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}>Order {r.order?.orderNumber}</Lead> },
              { head: "Reason", cell: (r) => REASONS[r.reason] },
              { head: "Requested", cell: (r) => formatDate(r.createdAt) },
              { head: "Status", cell: (r) => <Status status={r.status} /> },
              { head: "Refund", right: true, cell: (r) => money(r.refundAmount) },
            ]} />
            <Pages data={data} one="return" many="returns" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

const RETURN_STEPS = {
  approved: { button: "Approve", title: "Approve this return?", text: "The customer is asked to send the items back.", done: "Return approved." },
  rejected: { button: "Reject", title: "Reject this return?", text: "Tell the customer why.", done: "Return rejected.", danger: true },
  received: { button: "Mark as received", title: "Have the items arrived?", text: "The refund is the next step.", done: "Marked as received." },
  refunded: { button: "Refund", title: "Refund this return?", text: "", done: "Refund made.", danger: true },
};

function ReturnStep({ doc, status, onDone }) {
  const money = useMoney();
  const [run, busy] = useAction();
  const step = RETURN_STEPS[status];
  const form = useForm({ staffNote: "", restock: doc.reason !== "damaged" });
  const submit = async (e) => {
    e.preventDefault();
    if (status === "rejected" && !form.values.staffNote.trim()) return form.showErrors({ staffNote: "Give the customer a reason." });
    const body = { status, ...(form.values.staffNote.trim() && { staffNote: form.values.staffNote }), ...(status === "received" && { restock: form.values.restock }) };
    if (await run({ url: `/admin/returns/${doc._id}`, method: "PATCH", body }, step.done, form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <p>{status === "refunded" ? (doc.order.paymentMethod === "stripe" ? `${money(doc.refundAmount)} goes back to the customer's card. This can't be undone.` : `This records that you gave ${money(doc.refundAmount)} back. No money moves by itself.`) : step.text}</p>
      {status === "received" && <Check label="Put the items back into stock" hint="Leave this off if they can't be sold again." {...form.check("restock")} />}
      {status !== "refunded" && <Field label="Message to the customer" optional={status !== "rejected"} as="textarea" rows={3} maxLength={500} {...form.field("staffNote")} />}
      <Button type="submit" busy={busy} variant={step.danger ? "danger" : "primary"}>{step.button}</Button>
    </form>
  );
}

export function ReturnDetail() {
  const { id } = useParams();
  const money = useMoney();
  const can = useCan();
  const query = useReadQuery({ url: `/admin/returns/${id}` });
  const [step, setStep] = useState("");
  return (
    <Ready query={query}>
      {({ return: doc, nextStatuses }) => (
        <Page back={["/returns", "All returns"]} title={`Return for ${doc.order.orderNumber}`} status={<Status status={doc.status} />} intro={`Requested on ${formatTime(doc.createdAt)}`} actions={
          can("returns.update") && nextStatuses.filter((s) => s !== "refunded" || can("refunds.create")).reverse().map((s) => <Button key={s} variant={s === "rejected" ? "plain" : "primary"} onClick={() => setStep(s)}>{RETURN_STEPS[s].button}</Button>)
        }>
          <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
            <Panel title="What's coming back">
              <ul className="mb-5 divide-y divide-line border-y border-line">{doc.items.map((i) => <li key={i.orderItem} className="py-3 font-medium">{i.quantity} × {i.name}</li>)}</ul>
              <Facts rows={[["Reason", REASONS[doc.reason]], ["Refund", money(doc.refundAmount)], ["Back in stock", doc.restocked ? "Yes" : "No"]]} />
              {doc.details && <p className="mt-5 whitespace-pre-line rounded-ui bg-sand p-4"><span className="block text-sm text-ink-soft">What the customer wrote</span>{doc.details}</p>}
            </Panel>
            <Panel title="Customer">
              <div className="flex items-center gap-3.5"><Initials name={doc.user?.name} /><div className="min-w-0 wrap-anywhere"><p className="font-medium">{doc.user?.name}</p><a className="text-sm text-ink-soft underline-offset-4 hover:underline" href={`mailto:${doc.order.email}`}>{doc.order.email}</a></div></div>
              <p className="mt-4 border-t border-line pt-4">{can("orders.read") && <Link className="link" to={`/orders/${doc.order._id}`}>Open order {doc.order.orderNumber}</Link>}</p>
              {doc.staffNote && <p className="mt-4 rounded-ui bg-sand p-4"><span className="block text-sm text-ink-soft">Your message</span>{doc.staffNote}</p>}
            </Panel>
          </div>
          <Dialog open={Boolean(step)} onClose={() => setStep("")} title={RETURN_STEPS[step]?.title}><ReturnStep key={step} doc={doc} status={step} onDone={() => setStep("")} /></Dialog>
        </Page>
      )}
    </Ready>
  );
}

export function Payments() {
  const money = useMoney();
  const can = useCan();
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/payments", ...filters });
  return (
    <Page title="Payments">
      <Filters filters={filters} set={set} tabs={{ name: "status", label: "Status", options: PAYMENT }} selects={[{ name: "provider", label: "Method", options: Object.entries(METHODS) }]} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Payments" rows={data.payments} empty="No payments match." columns={[
              { head: "Order", cell: (p) => <Lead to={can("orders.read") && p.order && `/orders/${p.order._id}`} title={p.order?.orderNumber}>{METHODS[p.provider]}</Lead> },
              { head: "Status", cell: (p) => <Status status={p.status} /> },
              { head: "Paid on", cell: (p) => (p.paidAt ? formatTime(p.paidAt) : "") },
              { head: "Transaction", minor: true, cell: (p) => <span className="break-all text-sm text-ink-soft">{p.transactionId}</span> },
              { head: "Refunded", right: true, cell: (p) => (p.refundedAmount ? money(p.refundedAmount) : "") },
              { head: "Amount", right: true, cell: (p) => money(p.amount) },
            ]} />
            <Pages data={data} one="payment" many="payments" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}
