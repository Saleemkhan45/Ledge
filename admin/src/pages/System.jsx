import { CreditCard, Mail, MessageSquare, Package, RotateCcw, ShoppingBag } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { Button, Check, Dialog, Facts, Field, Figures, Filters, formatTime, Lead, Nothing, Page, Pages, Panel, Ranking, Ready, SaveBar, Table, Tag } from "../components/ui.jsx";
import { useAction, useCan, useFilters, useForm, useMoney } from "../hooks.js";
import { errorMessage, useReadQuery, useTextMutation } from "../services/api.js";
import { RangeSelect } from "./Dashboard.jsx";
import { MessageForm } from "./People.jsx";

export function Reports() {
  const money = useMoney();
  const [filters, set] = useFilters();
  const days = filters.days || "30";
  const query = useReadQuery({ url: "/admin/reports", days });
  const [getText, { isLoading }] = useTextMutation();
  const download = async () => {
    try {
      const url = URL.createObjectURL(new Blob([await getText({ url: "/admin/reports/orders.csv", days }).unwrap()], { type: "text/csv" }));
      Object.assign(document.createElement("a"), { href: url, download: `orders-last-${days}-days.csv` }).click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <Page title="Reports" actions={<><RangeSelect value={days} onChange={(v) => set({ days: v })} /><Button variant="plain" busy={isLoading} onClick={download}>Download orders (CSV)</Button></>}>
      <Ready query={query}>
        {(data) => (
          <div className="grid gap-5">
            <Panel>
              <Figures rows={[
                ["Money received", money(data.netRevenue), "Minus refunds"],
                ["Orders placed", data.totals.orders, data.totals.cancelled ? `${data.totals.cancelled} more ${data.totals.cancelled === 1 ? "was" : "were"} cancelled` : "None were cancelled"],
                ["Value of those orders", money(data.totals.value)],
                ["Average order", money.round(data.totals.average)],
              ]} />
            </Panel>
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <Panel title="Best-selling products">
                <Ranking empty="Nothing sold in this period." rows={data.topProducts.map((p) => ({ key: p._id, name: p.name, note: `${p.units} sold`, value: money(p.sales), size: p.sales }))} />
                {data.topProducts.length > 0 && <p className="mt-5 text-sm text-ink-soft">Sales before discounts.</p>}
              </Panel>
              <div className="grid gap-5">
                <Panel title="Customers who ordered the most">
                  <Ranking empty="No orders in this period." rows={data.topCustomers.map((c) => ({ key: c._id, name: c._id, note: `${c.orders} ${c.orders === 1 ? "order" : "orders"}`, value: money(c.spent), size: c.spent }))} />
                </Panel>
                <Panel title="Inside the order value">
                  <Facts rows={[["Discounts given", money(data.totals.discount)], ["Delivery fees", money(data.totals.shipping)], ["Tax", money(data.totals.tax)]]} />
                </Panel>
              </div>
            </div>
          </div>
        )}
      </Ready>
    </Page>
  );
}

const dayText = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

const SERVICES = { cardPayments: "Card payments", googleSignIn: "Google sign-in", imageUpload: "Image upload", email: "Email" };

/** A heading and what it's for on the left, its fields on the right. */
const Group = ({ title, about, children }) => (
  <section className="grid gap-x-10 gap-y-5 p-5 sm:p-6 xl:grid-cols-[13rem_1fr]">
    <div><h2>{title}</h2><p className="mt-1.5 text-sm text-ink-soft">{about}</p></div>
    <div className="grid gap-5">{children}</div>
  </section>
);

const DAYS = ["standardMinDays", "standardMaxDays", "expressMinDays", "expressMaxDays"];
function SettingsForm({ settings }) {
  const money = useMoney();
  const [run, busy] = useAction();
  const promo = settings.promo || {};
  const form = useForm({
    ...settings,
    "promo.isActive": promo.isActive ?? false, "promo.title": promo.title || "", "promo.text": promo.text || "", "promo.linkLabel": promo.linkLabel || "",
    "promo.linkUrl": promo.linkUrl || "", "promo.tone": promo.tone || "forest", "promo.startsAt": dayText(promo.startsAt), "promo.endsAt": dayText(promo.endsAt),
    shippingFee: money.toText(settings.shippingFee), expressFee: money.toText(settings.expressFee),
    ...Object.fromEntries(DAYS.map((name) => [name, String(settings[name] ?? "")])),
    freeShippingThreshold: settings.freeShippingThreshold ? money.toText(settings.freeShippingThreshold) : "", taxRateBps: String(settings.taxRateBps / 100),
  });
  const submit = async (e) => {
    e.preventDefault();
    const v = form.values;
    const shippingFee = money.toMinor(v.shippingFee) ?? 0;
    const freeShippingThreshold = money.toMinor(v.freeShippingThreshold) ?? 0;
    const expressFee = money.toMinor(v.expressFee) ?? 0;
    const days = Object.fromEntries(DAYS.map((name) => [name, v[name] === "" ? NaN : Number(v[name])]));
    const taxRateBps = Math.round(Number(v.taxRateBps || 0) * 100);
    const errors = {};
    if (Number.isNaN(shippingFee)) errors.shippingFee = "Enter an amount.";
    if (Number.isNaN(freeShippingThreshold)) errors.freeShippingThreshold = "Enter an amount, or leave this empty.";
    if (Number.isNaN(expressFee)) errors.expressFee = "Enter an amount.";
    for (const name of DAYS) if (!(Number.isInteger(days[name]) && days[name] >= 0 && days[name] <= 60)) errors[name] = "Enter a whole number of days, up to 60.";
    for (const kind of ["standard", "express"]) if (!errors[`${kind}MaxDays`] && days[`${kind}MaxDays`] < days[`${kind}MinDays`]) errors[`${kind}MaxDays`] = "This can't be fewer than the fewest days.";
    if (!(taxRateBps >= 0 && taxRateBps <= 10_000)) errors.taxRateBps = "Enter a percentage from 0 to 100.";
    if (Object.keys(errors).length) return form.showErrors(errors);
    const { storeName, supportEmail, announcement, codEnabled } = v;
    const businessAddress = (v.businessAddress || "").trim();
    const taxNumber = (v.taxNumber || "").trim();
    const banner = {
      isActive: v["promo.isActive"], title: v["promo.title"].trim(), text: v["promo.text"].trim(), linkLabel: v["promo.linkLabel"].trim(), linkUrl: v["promo.linkUrl"].trim(), tone: v["promo.tone"],
      startsAt: v["promo.startsAt"] ? `${v["promo.startsAt"]}T00:00:00.000Z` : null, endsAt: v["promo.endsAt"] ? `${v["promo.endsAt"]}T23:59:59.000Z` : null,
    };
    if (await run({ url: "/admin/settings", method: "PATCH", body: { storeName, supportEmail, announcement, businessAddress, taxNumber, codEnabled, shippingFee, freeShippingThreshold, expressEnabled: v.expressEnabled, expressFee, ...days, taxRateBps, returnWindowDays: Number(v.returnWindowDays), promo: banner } }, "Settings saved.", form.fail)) form.saved();
  };
  return (
    <form noValidate onSubmit={submit}>
      <div className="panel divide-y divide-line">
        <Group title="Your store" about="How customers see and reach you.">
          <Field label="Store name" {...form.field("storeName")} maxLength={40} />
          <Field label="Support email" optional type="email" hint="Shown on the contact page and on receipts." {...form.field("supportEmail")} />
          <Field label="Announcement" optional hint="A line at the top of every page in the store." {...form.field("announcement")} maxLength={140} />
        </Group>
        <Group title="Invoices" about="Printed at the top of every invoice, next to your store name and support email.">
          <Field label="Business address" optional as="textarea" rows={3} hint="The address your business is registered at." {...form.field("businessAddress")} maxLength={300} />
          <Field label="Tax registration number" optional hint="For example your NTN, if the law where you sell asks for it on invoices." {...form.field("taxNumber")} maxLength={40} />
        </Group>
        <Group title="Home page banner" about="An offer or news, shown under the big picture on the home page.">
          <Check label="Show the banner" hint="It appears only between its first and last day, if you set them." {...form.check("promo.isActive")} />
          <Field label="Headline" {...form.field("promo.title")} maxLength={80} />
          <Field label="Text" optional as="textarea" rows={2} {...form.field("promo.text")} maxLength={200} />
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field label="Button text" optional {...form.field("promo.linkLabel")} maxLength={30} />
            <Field label="Button link" optional hint="A page of this store, such as /products?onSale=true" {...form.field("promo.linkUrl")} />
          </div>
          <div className="grid items-start gap-5 sm:grid-cols-3">
            <Field label="Colour" as="select" {...form.field("promo.tone")}>
              <option value="forest">Forest green</option>
              <option value="sage">Pale sage</option>
              <option value="sand">Beige</option>
            </Field>
            <Field label="First day" optional type="date" {...form.field("promo.startsAt")} />
            <Field label="Last day" optional type="date" {...form.field("promo.endsAt")} />
          </div>
        </Group>
        <Group title="Delivery" about="Customers choose at checkout. The fee is added to the order, and the working days are shown before and after they buy.">
          <p className="font-medium">Standard delivery</p>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field label={`Fee (${money.currency})`} inputMode="decimal" {...form.field("shippingFee")} />
            <Field label={`Free from (${money.currency})`} optional inputMode="decimal" hint="Leave empty to always charge the fee." {...form.field("freeShippingThreshold")} />
            <Field label="Fewest working days" type="number" min="0" max="60" {...form.field("standardMinDays")} />
            <Field label="Most working days" type="number" min="0" max="60" {...form.field("standardMaxDays")} />
          </div>
          <Check label="Offer express delivery" hint="Turn it on only if your courier can deliver this fast. It is never free." {...form.check("expressEnabled")} />
          {form.values.expressEnabled && (
            <div className="grid items-start gap-5 sm:grid-cols-3">
              <Field label={`Express fee (${money.currency})`} inputMode="decimal" {...form.field("expressFee")} />
              <Field label="Fewest working days" type="number" min="0" max="60" {...form.field("expressMinDays")} />
              <Field label="Most working days" type="number" min="0" max="60" {...form.field("expressMaxDays")} />
            </div>
          )}
        </Group>
        <Group title="Payment and returns" about="What applies to every new order.">
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field label="Tax (%)" inputMode="decimal" hint="Added to the price of the items." {...form.field("taxRateBps")} />
            <Field label="Days to return" type="number" min="0" {...form.field("returnWindowDays")} />
          </div>
          <Check label="Offer cash on delivery" {...form.check("codEnabled")} />
        </Group>
      </div>
      <SaveBar form={form} busy={busy} action="Save settings" />
    </form>
  );
}

export function SettingsPage() {
  const query = useReadQuery({ url: "/admin/settings" });
  return (
    <Page title="Settings">
      <Ready query={query}>
        {({ settings, services }) => (
          <div className="grid items-start gap-5 lg:grid-cols-[1fr_19rem]">
            <SettingsForm settings={settings} />
            <Panel title="Connected services">
              <Facts rows={Object.entries(SERVICES).map(([key, name]) => [name, services[key] ? <Tag key={key} tone="forest">Connected</Tag> : <Tag key={key}>Not connected</Tag>])} />
              <p className="mt-5 border-t border-line pt-4 text-sm text-ink-soft">Their keys are set in the server&apos;s environment, never here. The README explains how.</p>
            </Panel>
          </div>
        )}
      </Ready>
    </Page>
  );
}

const AREAS = [["auth", "Sign-ins"], ["product", "Products"], ["category", "Categories"], ["inventory", "Inventory"], ["order", "Orders"], ["refund", "Refunds"], ["return", "Returns"], ["customer", "Customers"], ["subscriber", "Newsletter"], ["coupon", "Coupons"], ["sale", "Timed sales"], ["staff", "Staff"], ["settings", "Settings"], ["report", "Reports"], ["notification", "Messages"], ["review", "Reviews"]];
const AMOUNTS = ["price", "compareAtPrice", "shippingFee", "freeShippingThreshold", "expressFee", "minSubtotal", "maxDiscount", "amount"];
const LABELS = { taxNumber: "Tax registration number", percentOff: "Percent off", appliesTo: "Products in the sale", compareAtPrice: "Price before reduction", shippingFee: "Standard delivery fee", expressFee: "Express delivery fee", expressEnabled: "Express delivery", standardMinDays: "Standard delivery, fewest days", standardMaxDays: "Standard delivery, most days", expressMinDays: "Express delivery, fewest days", expressMaxDays: "Express delivery, most days", freeShippingThreshold: "Free delivery from", taxRateBps: "Tax", minSubtotal: "Minimum order", maxDiscount: "Largest discount", isActive: "Published or active", isFeatured: "Featured", codEnabled: "Cash on delivery", lowStockThreshold: "Low stock from", returnWindowDays: "Days to return", promo: "Home page banner" };
/** "storeName" -> "Store name" */
const showField = (field) => LABELS[field] || field.replace(/([A-Z])/g, (c) => ` ${c.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase());
const showValue = (v, field, money) => (typeof v === "number" && AMOUNTS.includes(field) ? money(v) : typeof v === "number" && field === "taxRateBps" ? `${v / 100}%` : typeof v === "boolean" ? (v ? "yes" : "no") : v === null || v === "" ? "empty" : typeof v === "object" ? JSON.stringify(v) : String(v));
const actionName = (action) => action.replace(/^auth\./, "").replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());

export function AuditLog() {
  const money = useMoney();
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/audit-logs", ...filters });
  return (
    <Page title="Audit log" intro="Who did what in the admin area. Entries can't be edited or deleted here.">
      <Filters filters={filters} set={set} selects={[{ name: "action", label: "Area", options: AREAS.map(([v, t]) => [`${v}.`, t]) }]} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Audit log" rows={data.logs} empty="No entries." columns={[
              { head: "Action", cell: (l) => <Lead title={actionName(l.action)}>{formatTime(l.createdAt)}</Lead> },
              { head: "Details", wide: true, cell: (l) => (
                <>
                  {l.summary}
                  {l.changes && Object.entries(l.changes).map(([field, { from, to }]) => <span key={field} className="block text-sm text-ink-soft wrap-anywhere">{showField(field)}: {showValue(from, field, money)} to {showValue(to, field, money)}</span>)}
                </>
              ) },
              { head: "Who", cell: (l) => <span className="wrap-anywhere">{l.actorEmail || "System"}</span> },
              { head: "IP address", minor: true, cell: (l) => <span className="text-ink-soft">{l.ip}</span> },
            ]} />
            <Pages data={data} one="entry" many="entries" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

const KINDS = { order: ShoppingBag, return: RotateCcw, stock: Package, payment: CreditCard, message: MessageSquare, contact: Mail };

export function Notifications() {
  const can = useCan();
  const query = useReadQuery({ url: "/notifications" });
  const [run, busy] = useAction();
  const [writing, setWriting] = useState(false);
  return (
    <Page title="Notifications" actions={
      <>
        {query.data?.unread > 0 && <Button variant="plain" busy={busy} onClick={() => run({ url: "/notifications/read" })}>Mark all as read</Button>}
        {can("notifications.send") && <Button onClick={() => setWriting(true)}>Message all customers</Button>}
      </>
    }>
      <Ready query={query}>
        {({ notifications }) => (notifications.length ? (
          <ul className="panel divide-y divide-line">
            {notifications.map((n) => {
              const Icon = KINDS[n.type] || Mail;
              return (
                <li key={n._id} className="relative flex gap-4 px-5 py-4 transition-colors hover:bg-ivory">
                  <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-full ${n.isRead ? "bg-sand text-ink-soft" : "bg-forest text-white"}`}><Icon size={18} strokeWidth={1.75} /></span>
                  <div className="min-w-0 grow sm:flex sm:justify-between sm:gap-6">
                    <div className="min-w-0 wrap-anywhere">
                      <p className={n.isRead ? "" : "font-medium"}>{n.link ? <Link className="underline-offset-4 after:absolute after:inset-0 hover:underline" to={n.link}>{n.title}</Link> : n.title}{!n.isRead && <span className="sr-only"> (unread)</span>}</p>
                      {n.body && <p className="mt-0.5 max-w-prose whitespace-pre-line text-ink-soft">{n.body}</p>}
                    </div>
                    <p className="shrink-0 text-sm text-ink-soft max-sm:mt-1">{formatTime(n.createdAt)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <Nothing title="All quiet">New orders, returns and stock warnings appear here.</Nothing>)}
      </Ready>
      <Dialog open={writing} onClose={() => setWriting(false)} title="Message all customers"><MessageForm onDone={() => setWriting(false)} /></Dialog>
    </Page>
  );
}
