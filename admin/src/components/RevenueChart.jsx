import { useState } from "react";
import { useMoney } from "../hooks.js";

// "2026-03-01" is a calendar day in the store's time zone, so it's read and shown as UTC to keep it from shifting.
const day = (iso) => new Date(`${iso}T00:00:00Z`);
const show = (iso, options) => day(iso).toLocaleDateString(undefined, { timeZone: "UTC", ...options });
const SHORT = { day: "numeric", month: "short" };

/** Days up to a month, then weeks, then months, so every point stands for enough to compare. */
function group(series) {
  if (series.length <= 32) return series.map((d) => ({ key: d.date, tick: show(d.date, SHORT), label: show(d.date, SHORT), revenue: d.revenue, previous: d.previous || 0 }));
  const buckets = new Map();
  series.forEach((d, i) => {
    const key = series.length <= 100 ? Math.floor((series.length - 1 - i) / 7) : d.date.slice(0, 7);
    const bucket = buckets.get(key) || { key, from: d.date, revenue: 0, previous: 0 };
    bucket.revenue += d.revenue;
    bucket.previous += d.previous || 0;
    bucket.to = d.date;
    buckets.set(key, bucket);
  });
  return [...buckets.values()].map((b) =>
    series.length <= 100
      ? { ...b, tick: show(b.from, SHORT), label: `${show(b.from, SHORT)} to ${show(b.to, SHORT)}` }
      : { ...b, tick: show(b.from, { month: "short" }), label: show(b.from, { month: "long", year: "numeric" }) }
  );
}

function niceMax(value) {
  if (value <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= value);
}

const Key = ({ dashed, children }) => (
  <span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`w-5 border-t-2 ${dashed ? "border-dashed border-[#8f877b]" : "border-forest"}`} />{children}</span>
);

export function RevenueChart({ series }) {
  const money = useMoney();
  const [active, setActive] = useState(null);
  const points = group(series);
  const hasPrevious = points.some((p) => p.previous > 0);

  if (!points.some((p) => p.revenue) && !hasPrevious) return <p className="bg-ivory px-6 py-16 text-center text-ink-soft">No payments were received in this period.</p>;

  const max = niceMax(Math.max(...points.map((p) => Math.max(p.revenue, p.previous))));
  const x = (i) => (points.length > 1 ? (i / (points.length - 1)) * 100 : 50);
  const y = (v) => 100 - (Math.max(0, v) / max) * 100;
  const line = (field) => points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p[field])}`).join("");
  const now = active === null ? null : points[active];
  const follow = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))));
  };
  const every = Math.ceil((points.length - 1) / 5) || 1;
  const ticks = points.map((p, i) => ({ ...p, i })).filter(({ i }) => i % every === 0);

  return (
    <figure>
      <figcaption className="mb-5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft"><Key>This period</Key>{hasPrevious && <Key dashed>The period before</Key>}</figcaption>
      <div className="flex gap-3">
        <div className="flex h-52 flex-col justify-between text-right text-sm text-ink-soft" aria-hidden="true">
          {[max, max / 2, 0].map((v) => <span key={v} className="-my-2.5">{money.compact(v)}</span>)}
        </div>
        <div className="min-w-0 grow">
          <div className="relative h-52 touch-pan-y border-b border-ink/40" onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setActive(null)}>
            <div className="absolute inset-x-0 top-0 border-t border-line" />
            <div className="absolute inset-x-0 top-1/2 border-t border-line" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="reveal absolute inset-0 size-full overflow-visible">
              <path d={`${line("revenue")}L${x(points.length - 1)} 100L${x(0)} 100Z`} className="fill-forest/10" />
              {hasPrevious && <path d={line("previous")} fill="none" stroke="#8f877b" strokeWidth="1.5" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
              <path d={line("revenue")} fill="none" className="stroke-forest" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {now && (
              <>
                <div className="pointer-events-none absolute inset-y-0 border-l border-ink/35" style={{ left: `${x(active)}%` }} />
                <div className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-forest ring-2 ring-white" style={{ left: `${x(active)}%`, top: `${y(now.revenue)}%` }} />
                <div className="pointer-events-none absolute top-2 z-10 whitespace-nowrap rounded-ui bg-ink px-3.5 py-2.5 text-sm text-white" style={active < points.length / 2 ? { left: `calc(${x(active)}% + 0.75rem)` } : { right: `calc(${100 - x(active)}% + 0.75rem)` }}>
                  <span className="block text-white/75">{now.label}</span>
                  <span className="block text-base font-medium">{money(now.revenue)}</span>
                  {hasPrevious && <span className="block text-white/75">Before: {money(now.previous)}</span>}
                </div>
              </>
            )}
          </div>
          <div className="relative mt-2 h-5 text-sm text-ink-soft" aria-hidden="true">
            {ticks.map(({ key, tick, i }) => <span key={key} className={`absolute whitespace-nowrap ${i === 0 ? "" : x(i) > 95 ? "-translate-x-full" : "-translate-x-1/2"} ${i % (every * 2) ? "max-sm:hidden" : ""}`} style={{ left: `${x(i)}%` }}>{tick}</span>)}
          </div>
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="w-fit text-ink-soft hover:text-ink">Show as a table</summary>
        <table className="mt-3 w-full max-w-lg text-left">
          <caption className="sr-only">Revenue by period</caption>
          <thead><tr className="text-ink-soft"><th scope="col" className="py-1.5 font-normal">Period</th><th scope="col" className="py-1.5 text-right font-normal">Revenue</th><th scope="col" className="py-1.5 text-right font-normal">The period before</th></tr></thead>
          <tbody>
            {points.map((p) => <tr key={p.key} className="border-t border-line"><td className="py-1.5">{p.label}</td><td className="py-1.5 text-right">{money(p.revenue)}</td><td className="py-1.5 text-right">{money(p.previous)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
