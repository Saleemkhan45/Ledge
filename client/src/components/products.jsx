import { ArrowLeft, ArrowRight, Check, Eye, Heart, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useWishlist } from "../hooks/index.js";
import { mediaUrl, useProductsQuery } from "../services/api.js";
import { itemAdded } from "../store/cartSlice.js";
import { panelOpened, quickViewed } from "../store/uiSlice.js";
import { CompareButton } from "./CompareButton.jsx";
import { carry, scrollGently, unveil } from "./motion.jsx";
import { toneOf } from "./tones.js";
import { Price } from "./ui.jsx";

/** Fills its frame. The line drawings of older orders keep some space around them. */
export function ProductImage({ image, name, className = "", eager = false, ...props }) {
  if (!image?.url) return <div className="flex size-full items-center justify-center bg-sand p-4 text-center text-sm text-ink-soft">No picture yet</div>;
  return (
    <img
      src={mediaUrl(image.url)}
      alt={name === "" ? "" : image.alt || name}
      loading={eager ? "eager" : "lazy"}
      width="840"
      height="1050"
      className={`size-full ${/\.svg($|\?)/.test(image.url) ? "object-contain p-[10%]" : "object-cover"} ${className}`}
      {...props}
    />
  );
}

export function WishlistButton({ id, name, className = "", children }) {
  const { saved, isLoading, onToggle } = useWishlist(id);
  return (
    <button type="button" className={`${children ? "" : "icon-btn"} ${className}`} onClick={onToggle} disabled={isLoading} aria-pressed={saved} aria-label={`Save ${name} to wishlist`}>
      <Heart size={20} strokeWidth={1.5} aria-hidden="true" className={`transition-transform duration-300 ${saved ? "scale-110 fill-clay stroke-clay" : ""}`} />
      {children}
    </button>
  );
}

/**
 * How many of a product (or of its chosen option) can still be added, and the action that adds them and shows the cart.
 * A product with options and none chosen yet opens the quick view instead, where they are chosen: `choose` says so.
 */
export function useCartAdd(product, variant = null) {
  const dispatch = useDispatch();
  const choose = Boolean(product?.hasOptions && !variant);
  const inCart = useSelector((s) => s.cart.items.find((i) => i.product === product?._id && (i.variant || null) === (variant?._id || null))?.quantity || 0);
  const add = (quantity) => {
    if (choose) return dispatch(quickViewed(product.slug));
    dispatch(itemAdded({ product: product._id, variant: variant?._id || null, quantity }));
    dispatch(panelOpened("cart"));
  };
  return { inCart, left: (variant ? variant.stock : product?.stock || 0) - inCart, add, choose };
}

const DAY = 86_400_000;
const NEWEST = { sort: "newest", limit: 8 };

/** The one thing worth saying about a product, always taken from its real price, stock, sales and age. */
export function useBadge(product) {
  const { data } = useProductsQuery(NEWEST);
  if (!product) return null;
  if (product.stock === 0) return ["Sold out", "bg-white text-ink"];
  if (product.compareAtPrice > product.price) return [`${Math.max(1, Math.round((1 - product.price / product.compareAtPrice) * 100))}% off`, "bg-clay-dark text-white"];
  if (product.stock <= 5) return ["Limited", "bg-ink text-white"];
  if (product.isBestseller) return ["Bestseller", "bg-forest text-white"];
  if (data?.products.some((p) => p._id === product._id) && Date.now() - new Date(product.createdAt) < 30 * DAY) return ["New", "bg-tint-sage text-forest"];
  return null;
}
export function Badge({ product, className = "" }) {
  const badge = useBadge(product);
  return badge && <p className={`rounded-ui px-2.5 py-1 text-[0.8rem] font-medium leading-tight ${badge[1]} ${className}`}>{badge[0]}</p>;
}

/** The second picture is loaded when a mouse first comes near, and shown once it is there. */
function SecondPicture({ image }) {
  const [ready, setReady] = useState(false);
  return <ProductImage image={image} name="" eager onLoad={() => setReady(true)} className={`absolute inset-0 opacity-0 transition-opacity duration-500 ${ready ? "group-hover:opacity-100" : ""}`} />;
}

function QuickAdd({ product, add, choose }) {
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return undefined;
    const timer = setTimeout(() => setAdded(false), 1800);
    return () => clearTimeout(timer);
  }, [added]);
  return (
    <button
      type="button"
      onClick={() => { add(1); setAdded(!choose); }}
      className="flex h-11 items-center justify-center gap-2 bg-white text-sm font-medium text-ink shadow-lift transition-colors duration-200 hover:bg-forest hover:text-white pointer-fine:grow pointer-fine:rounded-ui pointer-coarse:size-11 pointer-coarse:rounded-full"
      aria-label={choose ? `Choose options of ${product.name}` : `Add ${product.name} to cart`}
    >
      {added ? <Check size={18} strokeWidth={1.75} aria-hidden="true" /> : <Plus size={18} strokeWidth={1.75} aria-hidden="true" />}
      <span className="pointer-coarse:hidden">{added ? "Added" : choose ? "Choose options" : "Add to cart"}</span>
    </button>
  );
}

/** `big` fills whatever height its place in a mosaic has. */
export function ProductCard({ product, big = false }) {
  const dispatch = useDispatch();
  const { left, add, choose } = useCartAdd(product);
  const [near, setNear] = useState(false);
  const picture = useRef(null);
  const { paper } = toneOf(product);
  return (
    <article className={`group relative ${big ? "flex h-full flex-col" : ""}`} onPointerEnter={(e) => e.pointerType === "mouse" && setNear(true)}>
      {/* The reveal's clip-path makes this its own layer, so the whole picture sits above the name's link (which covers the card)
          and lets clicks through to it; only the buttons take their own. */}
      <div ref={unveil} className={`unveil pointer-events-none relative z-1 overflow-hidden ${big ? "aspect-square lg:aspect-auto lg:grow" : "aspect-4/5"}`} style={{ backgroundColor: paper }}>
        <div ref={picture} className="absolute inset-0"><ProductImage image={product.images?.[0]} name={product.name} className="transition-transform duration-1000 ease-soft group-hover:scale-[1.04]" /></div>
        {near && product.images?.[1] && <SecondPicture image={product.images[1]} />}
        <Badge product={product} className="absolute left-3 top-3" />
        <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-10 flex justify-end gap-2 transition duration-300 ease-soft pointer-fine:translate-y-2 pointer-fine:opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
          {left > 0 && <QuickAdd product={product} add={add} choose={choose} />}
          <CompareButton id={product._id} name={product.name} className="flex size-11 shrink-0 items-center justify-center rounded-ui bg-white shadow-lift transition-colors duration-200 hover:bg-forest hover:text-white aria-pressed:bg-forest aria-pressed:text-white pointer-coarse:hidden max-sm:hidden" />
          <button type="button" onClick={() => dispatch(quickViewed(product.slug))} aria-label={`Quick view of ${product.name}`} title="Quick view" className="flex size-11 shrink-0 items-center justify-center rounded-ui bg-white shadow-lift transition-colors duration-200 hover:bg-forest hover:text-white pointer-coarse:hidden">
            <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
      <WishlistButton id={product._id} name={product.name} className="absolute! right-2 top-2 z-10 bg-white/85 hover:bg-white!" />
      <div className={`pt-4 ${big ? "flex flex-wrap items-baseline justify-between gap-x-6" : ""}`}>
        <h3 className={big ? "text-2xl! sm:text-3xl!" : "text-lg! sm:text-xl!"}>
          <Link to={`/products/${product.slug}`} viewTransition state={{ card: { slug: product.slug, name: product.name, image: product.images?.[0], paper } }} onClick={() => carry(picture.current)} className="after:absolute after:inset-0">{product.name}</Link>
        </h3>
        <Price price={product.priceFrom ?? product.price} from={product.priceFrom != null} compareAt={product.compareAtPrice} className={big ? "text-lg" : "mt-1"} />
      </div>
    </article>
  );
}

export const GRID = "grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 sm:gap-y-14 lg:grid-cols-4";
const BIG = "col-span-2 lg:row-span-2";
/** Which places in a grid of four columns are double-sized. Chosen so that the last row is full whenever it can be. */
const bigPlaces = (count) => (count % 4 === 1 && count > 4 ? [0] : count % 4 === 2 && count > 9 ? [0, 7] : []);
export const mosaic = (count) => {
  const places = bigPlaces(count);
  return { className: `${GRID} grid-flow-dense`, isBig: (i) => places.includes(i), placeOf: (i) => (places.includes(i) ? BIG : "") };
};

export const ProductGrid = ({ products, className = GRID }) => (
  <ul className={className}>
    {products.map((product, i) => <li key={product._id} style={{ "--i": i % 4 }}><ProductCard product={product} /></li>)}
  </ul>
);
export function Mosaic({ products }) {
  const { className, isBig, placeOf } = mosaic(products.length);
  return <ul className={className}>{products.map((product, i) => <li key={product._id} className={placeOf(i)} style={{ "--i": i % 4 }}><ProductCard product={product} big={isBig(i)} /></li>)}</ul>;
}

export const GridSkeleton = ({ count = 8, className = GRID }) => (
  <div role="status" className={className}>
    <span className="sr-only">Loading products</span>
    {Array.from({ length: count }, (_, i) => (
      <div key={i}>
        <div className="skeleton aspect-4/5" />
        <div className="skeleton mt-4 h-5 w-3/4" />
        <div className="skeleton mt-2.5 h-4 w-1/3" />
      </div>
    ))}
  </div>
);

/** A row of products that slides sideways, by touch or with its arrows. */
export function Rail({ products, title, children }) {
  const track = useRef(null);
  const [ends, setEnds] = useState([true, false]);
  const measure = () => {
    if (!track.current) return; // a last measurement can arrive while the page is being left
    const { scrollLeft, clientWidth, scrollWidth } = track.current;
    setEnds([scrollLeft < 8, scrollLeft + clientWidth > scrollWidth - 8]);
  };
  useEffect(() => {
    measure();
    const size = new ResizeObserver(measure);
    size.observe(track.current);
    return () => size.disconnect();
  }, [products]);
  const go = (way) => track.current.scrollBy({ left: way * track.current.clientWidth * 0.8, behavior: scrollGently() });
  return (
    <>
      <div className="wrap mb-8 flex items-end justify-between gap-6 sm:mb-10">
        <div><h2>{title}</h2>{children}</div>
        {!(ends[0] && ends[1]) && (
          <div className="hidden gap-2 sm:flex">
            {[[-1, ArrowLeft, "Earlier products", ends[0]], [1, ArrowRight, "More products", ends[1]]].map(([way, Icon, label, off]) => (
              <button key={way} type="button" onClick={() => go(way)} disabled={off} aria-label={label} className="flex size-12 items-center justify-center rounded-full border border-ink/40 transition-colors duration-200 enabled:hover:border-ink enabled:hover:bg-ink enabled:hover:text-white disabled:opacity-30">
                <Icon size={19} strokeWidth={1.5} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
      <ul ref={track} onScroll={measure} className="no-bar mx-auto flex max-w-[90rem] snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:scroll-px-8 sm:gap-6 sm:px-8 lg:scroll-px-12 lg:px-12">
        {products.map((product, i) => <li key={product._id} style={{ "--i": Math.min(i, 4) }} className="w-[62vw] shrink-0 snap-start sm:w-[34vw] lg:w-[min(23.5vw,21rem)]"><ProductCard product={product} /></li>)}
      </ul>
    </>
  );
}
