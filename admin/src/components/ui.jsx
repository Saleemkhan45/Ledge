import { ArrowLeft, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTitle } from "../hooks.js";
import { errorMessage, mediaUrl } from "../services/api.js";

/** `name` is the browser tab's title when the heading says something else. `back` is [address, text]. */
export function Page({ title, name, back, status, actions, children, intro }) {
  useTitle(name || title);
  return (
    <>
      {back && <Link to={back[0]} className="mb-3 inline-flex min-h-8 items-center gap-2 text-ink-soft transition-colors hover:text-ink"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />{back[1]}</Link>}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 lg:mb-7">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><h1 className="wrap-anywhere">{title}</h1>{status}</div>
          {intro && <p className="mt-1.5 max-w-prose text-ink-soft">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {children}
    </>
  );
}

export function Field({ label, error, hint, as: Tag = "input", className = "", optional, children, ...props }) {
  const id = useId();
  const described = [error && `${id}-e`, hint && `${id}-h`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label}{optional && <span className="font-normal text-ink-soft"> (optional)</span>}</label>
      <Tag id={id} className="input" aria-invalid={error ? "true" : undefined} aria-describedby={described} {...props}>{children}</Tag>
      {error && <p id={`${id}-e`} className="mt-1.5 text-sm font-medium text-bad">{error}</p>}
      {hint && <p id={`${id}-h`} className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export const Check = ({ label, hint, ...props }) => (
  <label className="flex min-h-10 cursor-pointer items-start gap-3 py-2">
    <input type="checkbox" className="mt-0.5 size-4.5 shrink-0 accent-forest" {...props} />
    <span>{label}{hint && <span className="block text-sm text-ink-soft">{hint}</span>}</span>
  </label>
);

export function Button({ busy, variant = "primary", className = "", children, ...props }) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} disabled={busy || props.disabled} aria-busy={busy || undefined} {...props}>
      {busy ? "Working…" : children}
    </button>
  );
}

export const Failed = ({ error, retry }) => (
  <div role="alert" className="panel p-6 sm:p-8">
    <h2>This couldn&apos;t be loaded</h2>
    <p className="mt-2 text-ink-soft">{errorMessage(error)}</p>
    {retry && <Button variant="plain" className="mt-5" onClick={retry}>Try again</Button>}
  </div>
);

export const Loading = ({ rows = 7 }) => (
  <div role="status" className="panel divide-y divide-line">
    <span className="sr-only">Loading</span>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex h-15 animate-pulse items-center gap-4 px-5">
        <span className="h-9 w-7 bg-sand" /><span className="h-3 bg-sand" style={{ width: `${26 - (i % 3) * 5}%` }} /><span className="ml-auto h-3 w-[12%] bg-sand" />
      </div>
    ))}
  </div>
);

/** Shows loading, failure or the content for a query. While another page or filter loads, what's there fades. */
export function Ready({ query, rows, children }) {
  if (query.error && !query.data) return <Failed error={query.error} retry={query.refetch} />;
  if (!query.data) return <Loading rows={rows} />;
  return <div className={`transition-opacity duration-200 ${query.currentData || !query.isFetching ? "" : "opacity-50"}`}>{children(query.data)}</div>;
}

export const Nothing = ({ children, title = "Nothing here" }) => (
  <div className="panel px-6 py-14 text-center"><p className="font-display text-xl">{title}</p><p className="mx-auto mt-1.5 max-w-prose text-ink-soft">{children}</p></div>
);

/** A `minor` column makes room for the others on a tablet, a `wide` one gets its own line on a phone. `to` makes the whole row open a page. Its first cell must hold the real link, for keyboards and screen readers. */
export function Table({ caption, columns, rows, empty = "Nothing here yet.", rowKey = (r) => r._id, to, bare }) {
  const navigate = useNavigate();
  if (!rows.length) return bare ? <p className="px-5 pb-6 text-ink-soft sm:px-6">{empty}</p> : <Nothing>{empty}</Nothing>;
  const open = (e, row) => {
    if (e.target.closest("a, button, input") || window.getSelection().toString()) return;
    const url = to(row);
    if (e.ctrlKey || e.metaKey) window.open(url, "_blank", "noopener");
    else navigate(url);
  };
  return (
    <div className={`relative overflow-x-auto ${bare ? "border-t border-line" : "panel"}`} tabIndex={0} role="region" aria-label={caption}>
      <table className="rows w-full text-left" role="table">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line text-sm text-ink-soft">
          <tr role="row">{columns.map((c) => <th key={c.head} scope="col" role="columnheader" className={`whitespace-nowrap px-4 py-3 font-normal first:pl-5 last:pr-5 max-lg:px-3 ${c.minor ? "md:max-lg:hidden" : ""} ${c.right ? "text-right" : ""}`}>{c.hideHead ? <span className="sr-only">{c.head}</span> : c.head}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row" onClick={to && ((e) => open(e, row))} className={`transition-colors duration-100 hover:bg-ivory ${to ? "cursor-pointer" : ""}`}>
              {columns.map((c) => (
                <td key={c.head} role="cell" data-label={c.hideHead ? "" : c.head} className={`max-w-md px-4 py-3 align-middle first:pl-5 last:pr-5 md:max-lg:px-3 ${c.wide ? "wide" : ""} ${c.minor ? "md:max-lg:hidden" : ""} ${c.right ? "whitespace-nowrap text-right" : ""}`}><div className="min-w-0">{c.cell(row)}</div></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The first cell of a list: what it is, and a quieter line below. */
export const Lead = ({ to, title, children, media }) => (
  <span className="flex items-center gap-3.5">
    {media}
    <span className="min-w-0">
      {to ? <Link to={to} className="font-medium underline-offset-4 hover:underline">{title}</Link> : <span className="font-medium">{title}</span>}
      {children && <span className="block text-sm text-ink-soft max-md:wrap-anywhere">{children}</span>}
    </span>
  </span>
);

export function Pages({ data, onPage, one, many }) {
  if (!data?.total) return null;
  const from = (data.page - 1) * data.limit + 1;
  return (
    <nav aria-label="Pages" className="mt-4 flex min-h-10 flex-wrap items-center justify-between gap-3">
      <p className="text-ink-soft">{data.pages > 1 ? `${from} to ${Math.min(data.total, data.page * data.limit)} of ${data.total} ${many}` : `${data.total} ${data.total === 1 ? one : many}`}</p>
      {data.pages > 1 && (
        <div className="flex gap-2.5">
          <Button variant="plain" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</Button>
          <Button variant="plain" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</Button>
        </div>
      )}
    </nav>
  );
}

/** One choice out of a few, all in view. */
export function Tabs({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-6 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`-mb-px min-h-11 shrink-0 border-b-2 transition-colors duration-150 -outline-offset-2 ${v === value ? "border-forest font-medium text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>{text}</button>
      ))}
    </div>
  );
}

/** `tabs` is the filter that matters most: { name, label, options }. The others are menus. The search follows the typing. */
export function Filters({ filters, set, search, tabs, selects = [] }) {
  const [q, setQ] = useState(filters.q || "");
  const sent = useRef(filters.q || "");
  const latest = useRef(set);
  useEffect(() => {
    latest.current = set;
  });
  useEffect(() => {
    if ((filters.q || "") !== sent.current) setQ(filters.q || "");
    sent.current = filters.q || "";
  }, [filters.q]);
  const find = (text) => {
    sent.current = text.trim();
    latest.current({ q: sent.current });
  };
  useEffect(() => {
    if (q.trim() === sent.current) return undefined;
    const timer = setTimeout(() => find(q), 350);
    return () => clearTimeout(timer);
  }, [q]);

  const names = [search && "q", tabs?.name, ...selects.map((s) => s.name)].filter(Boolean);
  const isFiltered = names.some((n) => filters[n]);
  const clear = () => {
    sent.current = "";
    setQ("");
    set(Object.fromEntries(names.map((n) => [n, ""])));
  };
  return (
    <div className="mb-5 grid gap-4">
      {tabs && <Tabs label={tabs.label} options={[["", "All"], ...tabs.options]} value={filters[tabs.name] || ""} onChange={(v) => set({ [tabs.name]: v })} />}
      {(search || selects.length > 0) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {search && (
            <form role="search" className="relative w-full sm:w-80" onSubmit={(e) => { e.preventDefault(); find(q); }}>
              <Search size={17} strokeWidth={1.75} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input type="search" className="input pl-10" aria-label={search} placeholder={search} value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
          )}
          {selects.map(({ name, label, options }) => (
            <select key={name} aria-label={label} className="input w-auto! max-sm:grow" value={filters[name] || ""} onChange={(e) => set({ [name]: e.target.value })}>
              <option value="">{label}: all</option>
              {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          ))}
          {isFiltered && <button type="button" className="link min-h-10 px-1" onClick={clear}>Clear filters</button>}
        </div>
      )}
    </div>
  );
}

/** Opens at the side for forms, or as a small box in the middle for a question. */
export function Dialog({ open, onClose, title, box, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) {
      dialog.showModal();
      // The first field, ready to type in. On a phone that would push the keyboard up unasked.
      const field = window.matchMedia("(pointer: fine)").matches && (dialog.querySelector("[data-first]") || dialog.querySelector("form :is(input:not([type=radio], [readonly]), select, textarea)"));
      (field || dialog.querySelector("h2")).focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={id} className={`p-0 shadow-lift ${box ? "box m-auto w-[min(29rem,calc(100vw-2rem))] rounded-ui" : "sheet"}`}>
      {open && (
        <div className={box ? "p-6 sm:p-7" : "flex min-h-full flex-col px-5 pb-8 pt-5 sm:px-8 sm:pt-7"}>
          <div className={`flex items-start justify-between gap-4 ${box ? "mb-3" : "mb-6"}`}>
            <h2 id={id} tabIndex={-1} className="text-2xl! outline-none wrap-anywhere">{title}</h2>
            <button type="button" className="icon-btn -mr-2 -mt-1.5" onClick={onClose} aria-label="Close"><X size={20} strokeWidth={1.75} aria-hidden="true" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A question before something that is hard to undo. The button repeats the action's name. */
export function Confirm({ ask, onClose, busy }) {
  return (
    <Dialog box open={Boolean(ask)} onClose={onClose} title={ask?.title}>
      <p className="text-ink-soft">{ask?.text}</p>
      <div className="mt-7 flex flex-wrap gap-2.5">
        <Button variant={ask?.safe ? "primary" : "danger"} busy={busy} onClick={ask?.onYes}>{ask?.action}</Button>
        <Button variant="plain" onClick={onClose}>Go back</Button>
      </div>
    </Dialog>
  );
}

/** Appears at the bottom as soon as something in a long form has changed. */
export function SaveBar({ form, busy, action, always }) {
  const { dirty } = form;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  if (!dirty && !always) return null;
  return (
    <div className="save-bar on-dark sticky bottom-4 z-10 mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-ui bg-ink py-2.5 pl-5 pr-2.5 text-white shadow-lift">
      <p role="status" className="grow">{dirty ? "You have unsaved changes" : "Nothing filled in yet"}</p>
      {dirty && <button type="button" className="min-h-10 px-2 underline decoration-white/40 underline-offset-4 hover:decoration-white" onClick={form.reset}>Discard</button>}
      <button type="submit" disabled={busy} className="btn bg-white text-ink hover:bg-sand">{busy ? "Working…" : action}</button>
    </div>
  );
}

// Colour says how things stand: ochre waits for someone, slate is moving, green is good, red went wrong, stone is over.
const LABELS = {
  pending: ["Pending", "ochre"], confirmed: ["To pack", "ochre"], processing: ["Packing", "slate"], shipped: ["On its way", "slate"],
  delivered: ["Delivered", "forest"], cancelled: ["Cancelled", "stone"],
  paid: ["Paid", "forest"], failed: ["Not paid", "bad"], refunded: ["Refunded", "stone"], partially_refunded: ["Partly refunded", "stone"],
  requested: ["Requested", "ochre"], approved: ["Approved", "slate"], rejected: ["Rejected", "stone"], received: ["Received", "slate"],
  published: ["Published", "forest"], draft: ["Hidden", "stone"], archived: ["Archived", "stone"],
  active: ["Active", "forest"], disabled: ["Disabled", "stone"], invited: ["Invited", "ochre"], expired: ["Expired", "stone"], scheduled: ["Scheduled", "slate"],
};
const TONES = {
  ochre: ["bg-tint-ochre", "bg-[#a97917]"], slate: ["bg-tint-slate", "bg-[#4f6c78]"], forest: ["bg-tint-forest", "bg-forest"],
  bad: ["bg-tint-bad", "bg-bad"], stone: ["bg-tint-stone", "bg-[#8b857b]"],
};
export const label = (status) => LABELS[status]?.[0] || status;
export const Tag = ({ tone = "stone", children }) => (
  <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-ui px-2 py-0.5 text-sm ${TONES[tone][0]}`}><span className={`size-1.5 rounded-full ${TONES[tone][1]}`} aria-hidden="true" />{children}</span>
);
export const Status = ({ status }) => <Tag tone={LABELS[status]?.[1]}>{label(status)}</Tag>;

const MARKS = { rose: "bg-mark-rose", glass: "bg-mark-glass", marigold: "bg-mark-marigold", sky: "bg-mark-sky", lilac: "bg-mark-lilac" };
export const mark = (color) => MARKS[color] || "bg-sand";

export const METHODS = { cod: "Cash on delivery", stripe: "Card" };
export const REASONS = { damaged: "Arrived damaged", wrong_item: "Wrong item", not_as_described: "Not as described", changed_mind: "Changed their mind", other: "Other" };

export const Picture = ({ url, className = "w-10" }) => (
  <span className={`block aspect-4/5 shrink-0 overflow-hidden bg-sand ${className}`}>
    {url && <img src={mediaUrl(url)} alt="" loading="lazy" className={`size-full ${/\.svg($|\?)/.test(url) ? "object-contain p-[8%]" : "object-cover"}`} />}
  </span>
);
export const Thumb = ({ product, className }) => <Picture url={product.images?.[0]?.url} className={className} />;

export const Initials = ({ name, className = "size-10" }) => (
  <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-tint-forest text-sm font-medium text-forest-dark ${className}`}>
    {(name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
  </span>
);

/** `flush` lets a list or table reach the panel's edges. */
export const Panel = ({ title, action, children, flush, className = "" }) => (
  <section className={`panel ${flush ? "" : "p-5 sm:p-6"} ${className}`}>
    {title && <div className={`flex items-baseline justify-between gap-3 ${flush ? "px-5 pb-4 pt-5 sm:px-6" : "mb-4"}`}><h2>{title}</h2>{action}</div>}
    {children}
  </section>
);

export const Facts = ({ rows }) => (
  <dl className="grid gap-2.5">
    {rows.filter(Boolean).map(([term, value]) => (
      <div key={term} className="flex items-baseline justify-between gap-4"><dt className="text-ink-soft">{term}</dt><dd className="text-right">{value}</dd></div>
    ))}
  </dl>
);

/** Big numbers side by side: [name, value, note]. */
export const Figures = ({ rows, className = "" }) => (
  <dl className={`grid grid-cols-2 gap-x-6 gap-y-6 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-x-0 lg:divide-x lg:divide-line ${className}`}>
    {rows.filter(Boolean).map(([name, value, note]) => (
      <div key={name} className="lg:px-6 lg:first:pl-0 lg:last:pr-0">
        <dt className="text-ink-soft">{name}</dt>
        <dd className="mt-1 font-display text-[clamp(1.6rem,1.2rem+1.3vw,2.2rem)] leading-tight tracking-tight">{value}</dd>
        {note && <dd className="mt-1 text-sm text-ink-soft">{note}</dd>}
      </div>
    ))}
  </dl>
);

/** A ranking: the bar shows each row's share of the best one. */
export const Ranking = ({ rows, empty }) => {
  if (!rows.length) return <p className="text-ink-soft">{empty}</p>;
  const best = Math.max(...rows.map((r) => r.size), 1);
  return (
    <ol className="grid gap-4">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-4"><span className="min-w-0 truncate">{r.name}<span className="ml-2 text-sm text-ink-soft">{r.note}</span></span><span className="shrink-0">{r.value}</span></div>
          <div className="mt-1.5 h-1.5 bg-sand" aria-hidden="true"><div className="h-full rounded-r-xs bg-forest" style={{ width: `${Math.max(1, (r.size / best) * 100)}%` }} /></div>
        </li>
      ))}
    </ol>
  );
};

export const formatDate = (v) => new Date(v).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const formatTime = (v) => new Date(v).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
