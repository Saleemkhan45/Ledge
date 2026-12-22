import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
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

/** One room, and everything in it that is for sale. The whole picture always fits the screen; on a phone the points are smaller, and arrows under it step through the pieces. */
export function Room({ name, start }) {
  const { picture, spots } = ROOMS[name];
  const { data } = useProductsQuery({ limit: 100 });
  const here = (data?.products || []).filter((p) => p.slug in spots);
  const [chosen, setChosen] = useState(start || Object.keys(spots)[0]);
  const product = here.find((p) => p.slug === chosen);
  // Left to right, the order the eye reads the picture in.
  const order = [...here].sort((a, b) => spots[a.slug][0] - spots[b.slug][0]);
  const step = (by) => {
    const at = order.findIndex((p) => p.slug === chosen);
    setChosen(order[(at + by + order.length) % order.length].slug);
  };
  return (
    <>
      <div className="appear">
        <div className="relative">
          <Picture name={picture} sizes="100vw" className="aspect-2000/1084 h-auto!" />
          {here.map((p) => (
            <button
              key={p._id} type="button" onClick={() => setChosen(p.slug)} aria-pressed={p.slug === chosen} aria-label={p.name} title={p.name}
              className="appear group/spot absolute flex size-6 -translate-1/2 items-center justify-center rounded-full sm:size-10 lg:size-12"
              style={{ left: `${spots[p.slug][0]}%`, top: `${spots[p.slug][1]}%` }}
            >
              {p.slug !== chosen && <span className="ping-soft absolute size-4 rounded-full border border-white sm:size-6" aria-hidden="true" />}
              <span aria-hidden="true" className={`flex items-center justify-center rounded-full shadow-lift transition-all duration-300 ease-soft ${p.slug === chosen ? "size-5 bg-forest sm:size-8" : "size-4 bg-white sm:size-6 sm:group-hover/spot:size-8"}`}>
                <span className={`size-1.5 rounded-full sm:size-2 ${p.slug === chosen ? "bg-white" : "bg-ink"}`} />
              </span>
            </button>
          ))}
          {/* On the empty wall, so it never covers another point. */}
          {product && <Card key={product._id} product={product} className="absolute right-12 top-10 z-10 hidden w-84 shadow-lift lg:flex" />}
        </div>
      </div>
      {product && (
        <div className="wrap flex items-center gap-3 pt-4 lg:hidden">
          <Card key={product._id} product={product} className="min-w-0 grow bg-sand!" />
          {order.length > 1 && (
            <div className="flex shrink-0 flex-col gap-2">
              <button type="button" className="icon-btn border border-ink/20" onClick={() => step(-1)} aria-label="Previous piece in this room"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
              <button type="button" className="icon-btn border border-ink/20" onClick={() => step(1)} aria-label="Next piece in this room"><ArrowRight size={20} strokeWidth={1.5} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      )}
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
          <p className="max-w-[40ch] text-lg text-ink-soft">Everything marked in these rooms is in the shop. <span className="lg:hidden">Tap a point, or use the arrows,</span><span className="max-lg:hidden">Choose a point</span> to see what it is.</p>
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
