import { Link } from "react-router-dom";
import { RevenueChart } from "../components/RevenueChart.jsx";
import { Figures, formatDate, Lead, Page, Panel, Ranking, Ready, Status, Table, Thumb } from "../components/ui.jsx";
import { useCan, useFilters, useMoney, useUser } from "../hooks.js";
import { useReadQuery } from "../services/api.js";

export const RANGES = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last 12 months"]];
export const RangeSelect = ({ value, onChange }) => (
  <select aria-label="Period" className="input w-auto!" value={value} onChange={(e) => onChange(e.target.value)}>
    {RANGES.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>
);

function change(now, before) {
  if (!before) return "Nothing to compare yet";
  const by = Math.round(((now - before) / before) * 100);
  return by ? `${by > 0 ? "Up" : "Down"} ${Math.abs(by)}% on the period before` : "Same as the period before";
}

const greeting = (hour) => (hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");

/** What is waiting for someone right now. Every number opens the list behind it. */
function Work({ data, can }) {
  const { pending = 0, confirmed = 0, processing = 0, shipped = 0 } = data.openOrders;
  const cells = [
    ...(can("orders.read") ? [
      ["To pack", confirmed, "/orders?status=confirmed"],
      ["Packing", processing, "/orders?status=processing"],
      ["On the way", shipped, "/orders?status=shipped"],
      pending > 0 && ["Waiting for payment", pending, "/orders?status=pending"],
    ] : []),
    can("returns.read") && ["Open returns", data.openReturns, "/returns"],
    can("inventory.read") && ["Low on stock", data.lowStock.length === 6 ? "6+" : data.lowStock.length, "/inventory?stock=low"],
  ].filter(Boolean);
  if (!cells.length) return null;
  return (
    <section aria-label="Work to do" className="on-dark overflow-hidden rounded-ui bg-forest text-white">
      <ul className="grid divide-y divide-white/15 sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0">
        {cells.map(([name, count, to]) => (
          <li key={name}>
            <Link to={to} className={`flex h-full items-center justify-between gap-4 px-5 py-3 -outline-offset-4 transition-colors duration-200 hover:bg-white/10 sm:flex-col-reverse sm:items-start sm:justify-end sm:gap-1 sm:px-6 sm:py-5 ${count ? "" : "text-white/60"}`}>
              <span>{name}</span><span className="font-display text-3xl leading-none tracking-tight sm:text-5xl">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Dashboard() {
  const can = useCan();
  const money = useMoney();
  const user = useUser();
  const [filters, set] = useFilters();
  const days = filters.days || "30";
  const query = useReadQuery({ url: "/admin/dashboard", days }, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  const { data: report } = useReadQuery({ url: "/admin/reports", days }, { skip: !can("reports.read") });
  const now = new Date();

  return (
    <Page name="Dashboard" title={`${greeting(now.getHours())}, ${user.name.split(" ")[0]}`} intro={now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} actions={<RangeSelect value={days} onChange={(v) => set({ days: v })} />}>
      <Ready query={query}>
        {(data) => (
          <div className="grid gap-5">
            <Work data={data} can={can} />
            <Panel>
              <Figures rows={[
                data.revenue && ["Revenue", money(data.revenue.total), change(data.revenue.total, data.revenue.previous)],
                ["Orders", data.orders.total, change(data.orders.total, data.orders.previous)],
                report && ["Average order", money.round(report.totals.average), "Including delivery"],
                ["New customers", data.newCustomers, "Accounts created"],
              ]} />
              {data.revenue && (
                <div className="mt-6 border-t border-line pt-5">
                  <RevenueChart series={data.revenue.series} />
                  <p className="mt-3 text-sm text-ink-soft">Payments received, minus refunds. Cash orders count once they&apos;re delivered.</p>
                </div>
              )}
            </Panel>
            <div className={`grid gap-5 ${report && can("orders.read") ? "lg:grid-cols-[1.35fr_1fr]" : ""}`}>
              {can("orders.read") && (
                <Panel flush title="Latest orders" action={<Link className="link" to="/orders">All orders</Link>}>
                  <Table bare caption="Latest orders" rows={data.recentOrders} empty="No orders yet." to={(o) => `/orders/${o._id}`} columns={[
                    { head: "Order", cell: (o) => <Lead to={`/orders/${o._id}`} title={o.orderNumber}>{o.shippingAddress.fullName}</Lead> },
                    { head: "Placed", cell: (o) => <span className="whitespace-nowrap">{formatDate(o.createdAt)}</span> },
                    { head: "Status", cell: (o) => <Status status={o.status} /> },
                    { head: "Total", right: true, cell: (o) => money(o.total) },
                  ]} />
                </Panel>
              )}
              {report && (
                <Panel title="Best sellers" action={<Link className="link" to={`/reports?days=${days}`}>Reports</Link>}>
                  <Ranking empty="Nothing sold in this period." rows={report.topProducts.slice(0, 7).map((p) => ({ key: p._id, name: p.name, note: `${p.units} sold`, value: money(p.sales), size: p.sales }))} />
                </Panel>
              )}
            </div>
            <Panel title="Low on stock" action={can("inventory.read") && <Link className="link" to="/inventory?stock=low">Inventory</Link>}>
              {!data.lowStock.length && <p className="text-ink-soft">Every product has enough stock.</p>}
              <ul className="-mb-2.5 grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">
                {data.lowStock.map((p) => (
                  <li key={p._id} className="flex items-center gap-3.5 border-t border-line py-2.5">
                    <Thumb product={p} className="w-9" />
                    <Link className="min-w-0 grow truncate font-medium underline-offset-4 hover:underline" to={`/products/${p._id}`}>{p.name}</Link>
                    <span className={p.stock ? "text-ink-soft" : "font-medium text-bad"}>{p.stock ? `${p.stock} left` : "Sold out"}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        )}
      </Ready>
    </Page>
  );
}
