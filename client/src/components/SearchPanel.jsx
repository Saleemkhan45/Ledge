import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { useCategoriesQuery, useProductsQuery } from "../services/api.js";
import { panelsClosed } from "../store/uiSlice.js";
import { ProductImage } from "./products.jsx";
import { CloseButton, Sheet } from "./Sheet.jsx";
import { Price } from "./ui.jsx";

function Contents({ onClose }) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, isFetching, isError } = useProductsQuery(q ? { q, limit: 6 } : { sort: "popular", limit: 6 });
  const { data: categories = [] } = useCategoriesQuery();
  const submit = (e) => {
    e.preventDefault();
    navigate(text.trim() ? `/products?q=${encodeURIComponent(text.trim())}` : "/products");
  };
  return (
    <div className="wrap pb-12 pt-4 sm:pt-6">
      <form role="search" onSubmit={submit} className="flex items-center gap-3 border-b border-ink pb-1">
        <button type="submit" className="icon-btn -ml-2" aria-label="Show all results"><Search size={24} strokeWidth={1.5} aria-hidden="true" /></button>
        <input
          type="search" data-focus value={text} onChange={(e) => setText(e.target.value)} maxLength={80} aria-label="Search products" placeholder="What are you looking for?"
          className="min-w-0 grow bg-transparent py-3 font-display text-2xl outline-none placeholder:text-ink-soft sm:text-4xl [&::-webkit-search-cancel-button]:hidden"
        />
        <CloseButton onClose={onClose} label="Close search" className="-mr-2" />
      </form>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_13rem]">
        <section aria-busy={isFetching}>
          <p className="mb-4 text-ink-soft" aria-live="polite">
            {isError ? "Search isn't available right now. Try again in a moment." : !q ? "Often looked at" : !data || isFetching ? "Searching" : data.total ? `${data.total} ${data.total === 1 ? "product" : "products"} for “${q}”` : `Nothing found for “${q}”. Try another word.`}
          </p>
          <ul className={`grid grid-cols-3 gap-x-4 gap-y-6 transition-opacity duration-200 sm:grid-cols-6 sm:gap-x-5 ${isFetching ? "opacity-50" : ""}`}>
            {data?.products.map((p) => (
              <li key={p._id} className="group relative">
                <div className="aspect-4/5 overflow-hidden bg-sand"><ProductImage image={p.images?.[0]} name="" eager className="transition-transform duration-700 ease-soft group-hover:scale-105" /></div>
                <Link to={`/products/${p.slug}`} className="mt-3 block font-display leading-tight after:absolute after:inset-0">{p.name}</Link>
                <Price price={p.price} className="mt-1 text-sm" />
              </li>
            ))}
          </ul>
          {q && !isFetching && data?.total > 6 && <Link to={`/products?q=${encodeURIComponent(q)}`} className="link mt-7 inline-block">See all {data.total} results</Link>}
        </section>
        <nav aria-label="Categories">
          <p className="mb-3 text-ink-soft">Or go to</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 lg:block">
            {categories.filter((c) => !c.parent).map((c) => <li key={c._id}><Link to={`/products?category=${c.slug}`} className="inline-block py-1 font-display text-lg underline-offset-4 hover:underline">{c.name}</Link></li>)}
          </ul>
        </nav>
      </div>
    </div>
  );
}

export function SearchPanel() {
  const dispatch = useDispatch();
  const open = useSelector((s) => s.ui.panel === "search");
  const close = () => dispatch(panelsClosed());
  return <Sheet open={open} onClose={close} side="top" aria-label="Search"><Contents onClose={close} /></Sheet>;
}
