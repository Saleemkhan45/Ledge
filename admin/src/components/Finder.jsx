import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMoney } from "../hooks.js";
import { useReadQuery } from "../services/api.js";
import { Initials, label, Thumb } from "./ui.jsx";

/** The first few matches of a list, once at least two characters are typed. */
function useMatches(url, q, allowed) {
  const skip = !allowed || q.length < 2;
  const { currentData } = useReadQuery({ url, q, limit: 4 }, { skip });
  return skip ? undefined : currentData;
}

function useLater(value) {
  const [later, setLater] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setLater(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return later;
}

/** Jumps to a page, order, product or customer from anywhere. Opens with the button or Ctrl+K. */
export function Finder({ pages, can }) {
  const dialog = useRef(null);
  const navigate = useNavigate();
  const money = useMoney();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current.open) dialog.current.close();
  }, [open]);

  const q = text.trim();
  const asked = useLater(q);
  const orders = useMatches("/admin/orders", asked, can("orders.read"));
  const products = useMatches("/admin/products", asked, can("products.read"));
  const customers = useMatches("/admin/customers", asked, can("customers.read"));

  const icon = (Icon) => <span className="flex w-8 justify-center text-ink-soft"><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>;
  const groups = [
    ["Pages", pages.filter(([name]) => name.toLowerCase().includes(q.toLowerCase())).map(([name, to, Icon]) => ({ to, name, media: icon(Icon) }))],
    q && ["Orders", (orders?.orders || []).map((o) => ({ to: `/orders/${o._id}`, name: o.orderNumber, note: `${o.shippingAddress.fullName}, ${label(o.status).toLowerCase()}`, end: money(o.total) }))],
    q && ["Products", (products?.products || []).map((p) => ({ to: `/products/${p._id}`, name: p.name, note: p.stock ? `${p.stock} in stock` : "Sold out", end: money(p.price), media: <Thumb product={p} className="w-8" /> }))],
    q && ["Customers", (customers?.customers || []).map((c) => ({ to: `/customers/${c._id}`, name: c.name, note: c.email, media: <Initials name={c.name} className="size-8" /> }))],
  ].filter((g) => g && g[1].length);
  const results = groups.flatMap(([, list]) => list);
  const current = Math.min(at, results.length - 1);
  const isLooking = q.length > 1 && (asked !== q || [["orders.read", orders], ["products.read", products], ["customers.read", customers]].some(([p, found]) => can(p) && !found));

  const close = () => {
    setOpen(false);
    setText("");
    setAt(0);
  };
  const go = (result) => {
    if (!result) return;
    close();
    navigate(result.to);
  };
  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && results.length) {
      e.preventDefault();
      const next = (current + step + results.length) % results.length;
      setAt(next);
      document.getElementById(`found-${next}`)?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter") {
      e.preventDefault();
      go(results[current]);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-10 w-full items-center gap-2.5 rounded-ui border border-white/20 px-3 text-left text-white/75 transition-colors hover:border-white/45 hover:text-white">
        <Search size={16} strokeWidth={1.75} aria-hidden="true" /> <span className="grow">Find anything</span>
        <kbd className="hidden font-sans text-xs text-white/65 lg:inline">Ctrl K</kbd>
      </button>
      <dialog ref={dialog} onClose={close} onClick={(e) => e.target === dialog.current && close()} aria-label="Find" className="box mx-auto mt-[10vh] w-[min(38rem,calc(100vw-2rem))] overflow-hidden rounded-ui p-0 shadow-lift">
        {open && (
          <div>
            <div className="relative border-b border-line">
              <Search size={19} strokeWidth={1.75} aria-hidden="true" className="absolute left-5 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                autoFocus
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="found"
                aria-activedescendant={results.length ? `found-${current}` : undefined}
                aria-label="Find a page, order, product or customer"
                placeholder="Page, order number, product or customer"
                className="h-15 w-full pl-13 pr-5 text-lg outline-none placeholder:text-ink-soft"
                value={text}
                onChange={(e) => { setText(e.target.value); setAt(0); }}
                onKeyDown={onKeyDown}
              />
            </div>
            <div id="found" role="listbox" aria-label="Results" className="max-h-[56vh] overflow-y-auto p-2.5">
              {groups.map(([group, list]) => (
                <div key={group} role="group" aria-label={group}>
                  <p aria-hidden="true" className="px-3 pb-1 pt-2.5 text-sm text-ink-soft">{group}</p>
                  {list.map((result) => {
                    const i = results.indexOf(result);
                    return (
                      <div key={result.to} id={`found-${i}`} role="option" tabIndex={-1} aria-selected={i === current} onPointerMove={() => setAt(i)} onClick={() => go(result)} onKeyDown={onKeyDown} className={`flex min-h-11 cursor-pointer items-center gap-3.5 rounded-ui px-3 py-1 ${i === current ? "bg-sand" : ""}`}>
                        {result.media}
                        <span className="min-w-0 grow truncate">{result.name}{result.note && <span className="ml-2.5 text-sm text-ink-soft">{result.note}</span>}</span>
                        {result.end && <span className="shrink-0">{result.end}</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
              {!results.length && <p className="px-3 py-6 text-ink-soft" role="status">{isLooking ? "Looking…" : `Nothing found for “${q}”.`}</p>}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
