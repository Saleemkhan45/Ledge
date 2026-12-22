import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProductsQuery } from "../services/api.js";
import { Picture } from "./pictures.jsx";
import { ProductImage, useCartAdd } from "./products.jsx";
import { ROOMS } from "./rooms.js";
import { Price } from "./ui.jsx";

function Card({ product, className = "" }) {
  const { left, add, choose } = useCartAdd(product);
  return (
    <div className={`appear flex gap-4 bg-ivory p-3 text-ink ${className}`}>
      <Link to={`/products/${product.slug}`} tabIndex={-1} aria-hidden="true" className="block aspect-4/5 w-22 shrink-0 overflow-hidden bg-sand"><ProductImage image={product.images?.[0]} name="" /></Link>
      <div className="flex min-w-0 flex-col py-1 pr-2">
        <h3 className="text-lg!"><Link to={`/products/${product.slug}`} className="underline-offset-4 hover:underline">{product.name}</Link></h3>
        <Price price={product.priceFrom ?? product.price} from={product.priceFrom != null} compareAt={product.compareAtPrice} className="mt-1 text-[0.95rem]" />
        {left > 0 ? <button type="button" className="link mt-auto min-h-11 self-start text-sm" onClick={() => add(1)}>{choose ? "Choose options" : "Add to cart"}</button> : <p className="mt-auto py-3 text-sm text-ink-soft">{product.stock ? "In your cart" : "Sold out"}</p>}
      </div>
    </div>
  );
}

/** One room, and everything in it that is for sale. On a phone the picture is wider than the screen, so you look around by swiping. */
export function Room({ name, start }) {
  const { picture, spots } = ROOMS[name];
  const { data } = useProductsQuery({ limit: 100 });
  const here = (data?.products || []).filter((p) => p.slug in spots);
  const [chosen, setChosen] = useState(start || Object.keys(spots)[0]);
  const view = useRef(null);
  const middle = spots[chosen]?.[0] ?? 50;
  const first = useRef(middle);
  useEffect(() => {
    const box = view.current;
    if (box) box.scrollLeft = (box.scrollWidth * first.current) / 100 - box.clientWidth / 2;
  }, []);
  const product = here.find((p) => p.slug === chosen);
  return (
    <>
      <div ref={view} className="no-bar appear overflow-x-auto overscroll-x-contain">
        <div className="relative w-[215vw] sm:w-[150vw] lg:w-full">
          <Picture name={picture} sizes="(min-width: 64rem) 100vw, 215vw" className="aspect-2000/1084 h-auto!" />
          {here.map((p) => (
            <button
              key={p._id} type="button" onClick={() => setChosen(p.slug)} aria-pressed={p.slug === chosen} aria-label={p.name} title={p.name}
              className="appear group/spot absolute flex size-12 -translate-1/2 items-center justify-center rounded-full"
              style={{ left: `${spots[p.slug][0]}%`, top: `${spots[p.slug][1]}%` }}
            >
              {p.slug !== chosen && <span className="ping-soft absolute size-6 rounded-full border border-white" aria-hidden="true" />}
              <span aria-hidden="true" className={`flex items-center justify-center rounded-full shadow-lift transition-all duration-300 ease-soft ${p.slug === chosen ? "size-8 bg-forest" : "size-6 bg-white group-hover/spot:size-8"}`}>
                <span className={`size-2 rounded-full ${p.slug === chosen ? "bg-white" : "bg-ink"}`} />
              </span>
            </button>
          ))}
          {/* On the empty wall, so it never covers another point. */}
          {product && <Card key={product._id} product={product} className="absolute right-12 top-10 z-10 hidden w-84 shadow-lift lg:flex" />}
        </div>
      </div>
      {product && <div className="wrap pt-4 lg:hidden"><Card key={product._id} product={product} className="bg-sand!" /></div>}
    </>
  );
}

export function ShopTheRoom() {
  const [name, setName] = useState("living");
  return (
    <section className="pt-28 lg:pt-44" aria-labelledby="the-room">
      <div className="wrap mb-10 grid items-end gap-x-10 gap-y-6 lg:mb-14 lg:grid-cols-[1.5fr_1fr]">
        <h2 id="the-room" className="max-w-[16ch] text-[clamp(2.5rem,1.4rem+4.4vw,5.4rem)]! leading-[1]!">Objects that make a house feel like home.</h2>
        <div className="lg:pb-2">
          <p className="max-w-[40ch] text-lg text-ink-soft">Everything marked in these rooms is in the shop. <span className="lg:hidden">Swipe to look around, and tap</span><span className="max-lg:hidden">Choose</span> a point to see what it is.</p>
          <div role="group" aria-label="Room" className="mt-5 flex flex-wrap gap-x-7">
            {Object.entries(ROOMS).map(([key, { title }]) => (
              <button key={key} type="button" aria-pressed={key === name} onClick={() => setName(key)} className={`min-h-11 border-b font-display text-xl transition-colors duration-300 ${key === name ? "border-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>{title}</button>
            ))}
          </div>
        </div>
      </div>
      <Room key={name} name={name} />
    </section>
  );
}
