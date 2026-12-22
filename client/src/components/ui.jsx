import { ChevronDown, LoaderCircle, Minus, Plus, Star } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router-dom";
import { errorMessage } from "../services/api.js";
import { useMoney } from "../hooks/index.js";

export function Field({ label, error, hint, as: Tag = "input", className = "", children, optional, ...props }) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-[0.95rem] font-medium">
        {label}
        {optional && <span className="font-normal text-ink-soft"> (optional)</span>}
      </label>
      <Tag id={id} className="input" aria-invalid={error ? "true" : undefined} aria-describedby={described} {...props}>
        {children}
      </Tag>
      {hint && <p id={`${id}-hint`} className="mt-2 text-sm text-ink-soft">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-2 text-sm font-medium text-bad">{error}</p>}
    </div>
  );
}

export function Button({ busy, variant = "primary", children, className = "", ...props }) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} disabled={busy || props.disabled} aria-busy={busy || undefined} {...props}>
      {busy ? <><LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> Working…</> : children}
    </button>
  );
}

/** `from`: the lowest of several prices, for a product whose options cost different amounts. */
export function Price({ price, compareAt, from = false, className = "" }) {
  const money = useMoney();
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 ${className}`}>
      <span className="font-medium">
        {from && <span className="font-normal text-ink-soft">From </span>}
        {compareAt > price && <span className="sr-only">Now </span>}
        {money(price)}
      </span>
      {compareAt > price && (
        <span className="text-ink-soft">
          <span className="sr-only">Before </span>
          <s>{money(compareAt)}</s>
        </span>
      )}
    </p>
  );
}

export function Stars({ value, count }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex gap-0.5" role="img" aria-label={`Rated ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={16} aria-hidden="true" className={n <= Math.round(value) ? "fill-clay stroke-clay" : "stroke-ink/40"} strokeWidth={1.5} />
        ))}
      </span>
      {count !== undefined && <span className="text-sm text-ink-soft">{count === 1 ? "1 review" : `${count} reviews`}</span>}
    </span>
  );
}

export function Quantity({ value, max, onChange, label, small = false }) {
  const limit = Math.max(1, Math.min(99, max ?? 99));
  const button = `flex items-center justify-center transition-colors duration-200 enabled:hover:bg-sand disabled:opacity-35 ${small ? "size-10" : "size-[3.125rem]"}`;
  return (
    <div className="inline-flex items-center rounded-ui border border-ink/40 bg-white" role="group" aria-label={label}>
      <button type="button" className={button} onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="One fewer">
        <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <span className="w-8 text-center font-medium" aria-live="polite">{value}</span>
      <button type="button" className={button} onClick={() => onChange(value + 1)} disabled={value >= limit} aria-label="One more">
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Empty({ title, children, to, action }) {
  return (
    <div className="bg-sand px-6 py-16 sm:px-12 sm:py-20">
      <h2>{title}</h2>
      {children && <div className="mt-3 max-w-prose text-ink-soft">{children}</div>}
      {to && <Link to={to} className="btn btn-primary mt-8">{action}</Link>}
    </div>
  );
}

export function Failed({ error, retry }) {
  return (
    <div role="alert" className="border border-bad/40 bg-card px-6 py-10 sm:px-10">
      <h2 className="text-3xl!">This part didn't load</h2>
      <p className="mt-3 text-ink-soft">{errorMessage(error)}</p>
      {retry && <Button variant="plain" className="mt-6" onClick={retry}>Try again</Button>}
    </div>
  );
}

export function Loading({ label = "Loading", rows = 3 }) {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-20" />)}
    </div>
  );
}

/** A heading that opens and closes the text below it. */
export const Fold = ({ title, open, children }) => (
  <details open={open} className="group/fold border-b border-ink/15">
    <summary className="flex min-h-16 items-center justify-between gap-4 font-display text-xl">
      {title}
      <ChevronDown size={20} strokeWidth={1.5} aria-hidden="true" className="shrink-0 transition-transform duration-300 group-open/fold:rotate-180" />
    </summary>
    <div className="pb-6">{children}</div>
  </details>
);

const STATUS = {
  pending: ["Waiting for payment", "bg-tint-ochre"],
  confirmed: ["Confirmed", "bg-tint-forest"],
  processing: ["Being packed", "bg-tint-forest"],
  shipped: ["On its way", "bg-tint-forest"],
  delivered: ["Delivered", "bg-forest text-white"],
  cancelled: ["Cancelled", "bg-sand"],
  requested: ["Requested", "bg-tint-ochre"],
  approved: ["Approved", "bg-tint-forest"],
  rejected: ["Not approved", "bg-tint-clay"],
  received: ["Received by us", "bg-tint-forest"],
  refunded: ["Refunded", "bg-forest text-white"],
};
export const statusLabel = (status) => STATUS[status]?.[0] || status;
export const Status = ({ status }) => (
  <span className={`inline-block rounded-ui px-2.5 py-1 text-sm font-medium leading-tight ${STATUS[status]?.[1] || "bg-sand"}`}>{statusLabel(status)}</span>
);

/** The first and last page, the current one and its neighbours. */
const near = (page, pages) => [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);

export function Pages({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const step = "flex min-h-11 items-center rounded-ui px-4 font-medium transition-colors duration-200 enabled:hover:bg-sand disabled:opacity-35";
  return (
    <nav aria-label="Pages" className="mt-16 flex flex-wrap items-center justify-center gap-1">
      <button type="button" className={step} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      {near(page, pages).map((n, i, shown) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - shown[i - 1] > 1 && <span className="px-1.5 text-ink-soft" aria-hidden="true">…</span>}
          <button type="button" onClick={() => onPage(n)} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} className={`flex size-11 items-center justify-center rounded-ui font-medium transition-colors duration-200 ${n === page ? "bg-ink text-white" : "hover:bg-sand"}`}>{n}</button>
        </span>
      ))}
      <button type="button" className={step} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}

export const formatDate = (value) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
