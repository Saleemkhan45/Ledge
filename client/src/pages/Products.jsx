import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MovingList } from "../components/motion.jsx";
import { CategoryPicture, Picture } from "../components/pictures.jsx";
import { GridSkeleton, mosaic, ProductCard } from "../components/products.jsx";
import { CloseButton, Sheet } from "../components/Sheet.jsx";
import { toneOfCategory } from "../components/tones.js";
import { Button, Empty, Failed, Pages } from "../components/ui.jsx";
import { useMoney, useTitle } from "../hooks/index.js";
import { useCategoriesQuery, useProductsQuery } from "../services/api.js";

const SORTS = [["newest", "Newest"], ["popular", "Best selling"], ["price-asc", "Price, low to high"], ["price-desc", "Price, high to low"], ["rating", "Best rated"]];
const PER_PAGE = 14; // two of them double-sized, which makes five full rows of four
const FILTERS = ["q", "category", "minPrice", "maxPrice", "minRating", "inStock", "onSale", "sort", "page"];
const RATINGS = [["", "Any rating"], ["4", "4 stars and up"], ["3", "3 stars and up"]];

const Group = ({ title, children }) => (
  <fieldset className="border-b border-ink/12 py-6 first:pt-0 last:border-b-0">
    <legend className="float-left mb-3 w-full font-display text-xl">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);
const Tick = ({ children, type = "checkbox", ...input }) => (
  <label className="flex min-h-10 cursor-pointer items-center gap-3 transition-colors duration-150 hover:text-forest">
    <input type={type} className="size-4.5 shrink-0 accent-forest" {...input} />
    {children}
  </label>
);

function Price({ minPrice, maxPrice, update }) {
  const money = useMoney();
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  useEffect(() => {
    setMin(minPrice ? String(minPrice / money.unit) : "");
    setMax(maxPrice ? String(maxPrice / money.unit) : "");
  }, [minPrice, maxPrice, money]);
  const toMinor = (text) => (Number(text) > 0 ? String(Math.round(Number(text) * money.unit)) : undefined);
  const input = { className: "input min-h-11! px-3!", type: "number", min: "0", step: "any", inputMode: "decimal" };
  return (
    <form onSubmit={(e) => { e.preventDefault(); update({ minPrice: toMinor(min), maxPrice: toMinor(max) }); }}>
      <div className="flex items-center gap-2">
        <input {...input} aria-label={`Lowest price in ${money.currency}`} placeholder="From" value={min} onChange={(e) => setMin(e.target.value)} />
        <span className="text-ink-soft" aria-hidden="true">to</span>
        <input {...input} aria-label={`Highest price in ${money.currency}`} placeholder="Any" value={max} onChange={(e) => setMax(e.target.value)} />
      </div>
      <button type="submit" className="link mt-2 min-h-11">Apply price</button>
    </form>
  );
}

function Filters({ get, update, categories, name }) {
  // A category's own row is followed by its subcategories once you are inside it.
  const current = categories.find((c) => c.slug === get("category"));
  const parent = current?.parent ? categories.find((c) => c._id === current.parent) : current;
  return (
    <>
      <Group title="Category">
        <Tick type="radio" name={name} checked={!current} onChange={() => update({ category: "" })}>Everything</Tick>
        {categories.filter((c) => !c.parent).map((c) => (
          <div key={c._id}>
            <Tick type="radio" name={name} checked={c === current} onChange={() => update({ category: c.slug })}>{c.name}</Tick>
            {c === parent && categories.filter((s) => s.parent === c._id).map((s) => (
              <div key={s._id} className="pl-7"><Tick type="radio" name={name} checked={s === current} onChange={() => update({ category: s.slug })}>{s.name}</Tick></div>
            ))}
          </div>
        ))}
      </Group>
      <Group title="Price"><Price minPrice={get("minPrice")} maxPrice={get("maxPrice")} update={update} /></Group>
      <Group title="Rating">
        {RATINGS.map(([value, label]) => <Tick key={label} type="radio" name={`${name}-rating`} checked={(get("minRating") || "") === value} onChange={() => update({ minRating: value })}>{label}</Tick>)}
      </Group>
      <Group title="Show only">
        {[["inStock", "In stock"], ["onSale", "Reduced prices"]].map(([key, label]) => <Tick key={key} checked={Boolean(get(key))} onChange={(e) => update({ [key]: e.target.checked && "true" })}>{label}</Tick>)}
      </Group>
    </>
  );
}

export default function Products() {
  // The address bar holds every filter, so a filtered page can be shared, bookmarked and stepped back through.
  const [params, setParams] = useSearchParams();
  const money = useMoney();
  const [open, setOpen] = useState(false);
  const { data: categories = [] } = useCategoriesQuery();
  const get = (name) => params.get(name) || undefined;

  const update = (changes) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { preventScrollReset: true });
  };

  const query = Object.fromEntries(FILTERS.map((n) => [n, get(n)]).filter(([, v]) => v));
  query.limit = PER_PAGE;
  const { data, error, isLoading, isFetching, refetch } = useProductsQuery(query);

  const current = categories.find((c) => c.slug === get("category"));
  const title = get("q") ? `Results for “${get("q")}”` : current?.name || (get("onSale") ? "Reduced prices" : get("sort") === "newest" ? "New arrivals" : "Shop all");
  const text = get("q") ? "" : current?.description || (get("onSale") ? "Good things at a lower price, while they last." : "Furniture, lamps, tableware and the small things in between.");
  useTitle(title);

  const [min, max] = [get("minPrice"), get("maxPrice")];
  const chips = [
    get("q") && [`“${get("q")}”`, { q: "" }],
    current && [current.name, { category: "" }],
    (min || max) && [min && max ? `${money(Number(min))} to ${money(Number(max))}` : min ? `From ${money(Number(min))}` : `Up to ${money(Number(max))}`, { minPrice: "", maxPrice: "" }],
    get("minRating") && [`${get("minRating")} stars and up`, { minRating: "" }],
    get("inStock") && ["In stock", { inStock: "" }],
    get("onSale") && ["Reduced prices", { onSale: "" }],
  ].filter(Boolean);
  const clearAll = () => update({ q: "", category: "", minPrice: "", maxPrice: "", minRating: "", inStock: "", onSale: "" });
  const onPage = (page) => {
    const next = new URLSearchParams(params);
    next.set("page", page);
    setParams(next);
    window.scrollTo(0, 0);
  };
  const top = current && (categories.find((c) => c._id === current.parent) || current);
  const count = data && `${data.total} ${data.total === 1 ? "product" : "products"}`;

  const { paper, dark } = get("q") ? toneOfCategory() : toneOfCategory(top?.slug);
  const { className, isBig, placeOf } = mosaic(data?.products.length || 0);
  const roots = categories.filter((c) => !c.parent);
  const filtered = chips.length - (current ? 1 : 0); // the category has its own row of buttons

  return (
    <>
      <div className={`transition-colors duration-700 ${dark ? "on-dark text-white" : ""}`} style={{ backgroundColor: paper }}>
        <div className={get("q") ? "" : "grid lg:grid-cols-2"}>
          {/* On very wide screens the heading keeps in line with the products below, while the picture runs to the edge. */}
          <div className="flex min-h-52 flex-col justify-end px-5 py-9 sm:px-8 lg:min-h-96 lg:py-12 lg:pr-12 lg:pl-[max(3rem,calc((100vw-90rem-15px)/2+3rem))] 2xl:min-h-[28rem]">
            <h1 className={get("q") ? "" : "text-[clamp(3rem,1.2rem+6vw,6.75rem)]! leading-[0.95]!"}>{title}</h1>
            {text && <p className="mt-4 max-w-[40ch] text-lg">{text}</p>}
          </div>
          {!get("q") && (
            <div key={top?.slug || "all"} className="appear relative hidden min-h-96 overflow-hidden lg:block">
              {top ? <CategoryPicture category={top} sizes="50vw" eager className="absolute inset-0" /> : <Picture name="kitchen" decorative sizes="60vw" eager className="absolute inset-0" />}
            </div>
          )}
        </div>
      </div>

      <div className="wrap pt-6 lg:pt-8">
        <div className="mb-8 flex flex-wrap items-center gap-x-5 gap-y-4 lg:mb-10">
          <ul aria-label="Departments" className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5 py-1 max-lg:w-screen sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            {[{ _id: "all", name: "Everything" }, ...roots].map((c) => {
              const on = c.slug === top?.slug;
              const tone = toneOfCategory(c.slug);
              return (
                <li key={c._id} className="shrink-0">
                  <button type="button" aria-pressed={on} onClick={() => update({ category: c.slug })} className={`min-h-11 rounded-full px-4.5 text-[0.95rem] font-medium transition-shadow duration-300 ${tone.dark ? "text-white" : ""} ${on ? "shadow-[0_0_0_2px_var(--color-ivory),0_0_0_3.5px_var(--color-ink)]" : "hover:shadow-[0_0_0_1.5px_var(--color-ink)]"}`} style={{ backgroundColor: tone.paper }}>{c.name}</button>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-3 max-lg:w-full lg:ml-auto">
            <p className="mr-auto whitespace-nowrap text-ink-soft lg:mr-3" aria-live="polite">{count || "Loading"}</p>
            <button type="button" className="btn btn-plain min-h-11! shrink-0 px-4!" onClick={() => setOpen(true)}><SlidersHorizontal size={17} strokeWidth={1.5} aria-hidden="true" /> Filter{filtered > 0 ? ` (${filtered})` : ""}</button>
            <select aria-label="Sort by" className="input min-h-11! w-auto! min-w-0 max-w-[11.5rem] py-1.5! pr-2!" value={get("sort") || "newest"} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>

        <section aria-label="Products" aria-busy={isFetching}>
          {filtered > 0 && (
            <ul aria-label="Active filters" className="-mt-2 mb-8 flex flex-wrap items-center gap-2">
              {chips.filter(([, change]) => !("category" in change)).map(([label, change]) => (
                <li key={label}>
                  <button type="button" onClick={() => update(change)} aria-label={`Remove filter: ${label}`} className="flex min-h-10 items-center gap-2 rounded-full border border-ink/40 pl-4 pr-3 text-[0.95rem] transition-colors duration-200 hover:bg-ink hover:text-white">
                    {label} <X size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              ))}
              {chips.length > 1 && <li><button type="button" className="link min-h-10 px-2" onClick={clearAll}>Clear all</button></li>}
            </ul>
          )}

          {error ? (
            <Failed error={error} retry={refetch} />
          ) : isLoading ? (
            <GridSkeleton count={8} />
          ) : data.products.length ? (
            <>
              <MovingList items={data.products} idOf={(p) => p._id} className={`${className} transition-opacity duration-200 ${isFetching ? "opacity-60" : ""}`} itemClassName={placeOf}>{(product, i) => <ProductCard product={product} big={isBig(i)} />}</MovingList>
              <Pages page={data.page} pages={data.pages} onPage={onPage} />
            </>
          ) : (
            <Empty title="Nothing matches">
              <p>Try another word, or remove a filter.</p>
              <Button className="mt-8" onClick={clearAll}>Show everything</Button>
            </Empty>
          )}
        </section>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} side="left" aria-label="Filters">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-ink/12 py-4 pl-6 pr-4">
            <h2 className="text-[1.75rem]!">Filters</h2>
            <CloseButton onClose={() => setOpen(false)} label="Close filters" />
          </div>
          <div className="grow overflow-y-auto p-6"><Filters get={get} update={update} categories={categories} name="category-sheet" /></div>
          <div className="flex gap-2 border-t border-ink/12 p-4">
            {chips.length > 0 && <Button variant="plain" className="px-5!" onClick={clearAll}>Clear all</Button>}
            <Button className="grow" onClick={() => setOpen(false)}>Show {count || "products"}</Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
