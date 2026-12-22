import { X } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { useProductsById } from "../hooks/index.js";
import { itemAdded } from "../store/cartSlice.js";
import { compareCleared, laterRemoved, recentCleared } from "../store/shelfSlice.js";
import { ProductImage, Rail } from "./products.jsx";
import { Button, Price } from "./ui.jsx";

/** What you looked at before, newest first. One product alone isn't worth a row. */
export function RecentlyViewed({ except, className = "" }) {
  const dispatch = useDispatch();
  const ids = useSelector((s) => s.shelf.recent).filter((id) => id !== except);
  const products = useProductsById(ids);
  if (products.length < 2) return null;
  return (
    <section className={className}>
      <Rail title="Recently viewed" products={products}>
        <button type="button" className="link mt-2 min-h-11 text-sm" onClick={() => dispatch(recentCleared())}>Clear this list</button>
      </Rail>
    </section>
  );
}

/** Things moved out of the cart without losing them. Prices and stock are today's. */
export function SavedForLater({ className = "" }) {
  const dispatch = useDispatch();
  const later = useSelector((s) => s.shelf.later);
  const products = useProductsById([...new Set(later.map((i) => i.product))]);
  // One row per saved line: the same product can be saved in two colours.
  const rows = later.map((item) => ({ ...item, p: products.find((p) => p._id === item.product) })).filter((row) => row.p);
  if (!rows.length) return null;
  return (
    <section className={className} aria-labelledby="later">
      <h2 id="later">Saved for later</h2>
      <p className="mt-2 text-ink-soft">Kept in this browser, with today&apos;s prices.</p>
      <ul className="mt-8 grid gap-x-10 border-t border-ink/12 md:grid-cols-2">
        {rows.map(({ p, quantity, variant = null, label }) => {
          const id = { product: p._id, variant };
          // The list's cards know a product's total stock, not each option's; the cart checks an option's own.
          const soldOut = !variant && p.stock === 0;
          return (
            <li key={`${p._id}:${variant || ""}`} className="grid grid-cols-[6.5rem_1fr] gap-x-5 border-b border-ink/12 py-6">
              <Link to={`/products/${p.slug}`} tabIndex={-1} aria-hidden="true" className="block aspect-4/5 self-start overflow-hidden bg-sand"><ProductImage image={p.images?.[0]} name="" /></Link>
              <div className="flex flex-col">
                <h3 className="text-xl!"><Link to={`/products/${p.slug}`} className="underline-offset-4 hover:underline">{p.name}</Link></h3>
                {label && <p className="mt-0.5 text-sm">{label}</p>}
                {!variant && <Price price={p.price} compareAt={p.compareAtPrice} className="mt-1" />}
                {soldOut ? <p className="mt-1 text-sm font-medium text-bad">Sold out</p> : !variant && p.stock <= 5 && <p className="mt-1 text-sm text-clay-dark">Only {p.stock} left</p>}
                <div className="mt-auto flex flex-wrap items-center gap-x-5 pt-3">
                  {!soldOut && p.stock > 0 ? (
                    <Button variant="plain" className="min-h-11! px-4! text-sm!" onClick={() => { dispatch(itemAdded({ ...id, quantity: variant ? quantity : Math.min(quantity, p.stock) })); dispatch(laterRemoved(id)); }}>Move to cart</Button>
                  ) : <Link to={`/products/${p.slug}`} className="link inline-flex min-h-11 items-center text-sm">Tell me when it&apos;s back</Link>}
                  <button type="button" className="link min-h-11 text-sm" onClick={() => dispatch(laterRemoved(id))}>Remove<span className="sr-only"> {p.name}{label && ` (${label})`}</span></button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Stays in the corner while you collect products to compare. */
export function CompareTray() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const products = useProductsById(useSelector((s) => s.shelf.compare));
  if (!products.length || /^\/(compare|checkout)/.test(pathname)) return null;
  return (
    <aside aria-label="Products to compare" className="on-dark appear fixed bottom-20 left-5 z-30 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-ui bg-ink py-2 pl-3 pr-1 text-white shadow-lift sm:left-8 lg:bottom-6 lg:left-12">
      <ul className="flex -space-x-2.5">
        {products.map((p) => <li key={p._id} className="aspect-4/5 w-9 overflow-hidden border-2 border-ink bg-sand"><ProductImage image={p.images?.[0]} name={p.name} /></li>)}
      </ul>
      {products.length > 1 ? <Link to="/compare" className="btn btn-light min-h-11! px-4!">Compare {products.length}</Link> : <p className="text-sm leading-snug">Choose another to compare</p>}
      <button type="button" className="icon-btn hover:bg-white/15!" onClick={() => dispatch(compareCleared())} aria-label="Clear the comparison"><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>
    </aside>
  );
}
