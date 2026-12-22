import { Link } from "react-router-dom";
import { Departments } from "../components/Departments.jsx";
import { Hero } from "../components/Hero.jsx";
import { DeliveryIcon, PaymentIcon, ReturnIcon } from "../components/icons.jsx";
import { Drift, unveil } from "../components/motion.jsx";
import { Picture } from "../components/pictures.jsx";
import { GridSkeleton, Mosaic, ProductGrid, Rail } from "../components/products.jsx";
import { ShopTheRoom } from "../components/ShopTheRoom.jsx";
import { Failed } from "../components/ui.jsx";
import { useMoney, useTitle } from "../hooks/index.js";
import { useProductsQuery, useSettingsQuery } from "../services/api.js";

const PROMO_TONES = {
  forest: ["on-dark bg-forest text-white", "btn-light"],
  sage: ["bg-tint-sage text-ink", "btn-primary"],
  sand: ["bg-sand text-ink", "btn-primary"],
};

/** The banner set under Settings in the admin area. The server only sends it while it is on and within its dates. */
function Promo() {
  const { data: settings } = useSettingsQuery();
  const promo = settings?.promo;
  if (!promo) return null;
  const [surface, button] = PROMO_TONES[promo.tone] || PROMO_TONES.forest;
  return (
    <section className={surface} aria-label="Offer">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-12 gap-y-6 py-12 lg:py-16">
        <div className="max-w-3xl">
          <h2>{promo.title}</h2>
          {promo.text && <p className="mt-3 max-w-prose text-lg opacity-85">{promo.text}</p>}
        </div>
        {promo.linkUrl && <Link to={promo.linkUrl} className={`btn ${button} shrink-0`}>{promo.linkLabel}</Link>}
      </div>
    </section>
  );
}

function NewArrivals() {
  const { data, error, isLoading, refetch } = useProductsQuery({ sort: "newest", limit: 5 });
  if (data && !data.products.length) return null;
  return (
    <section className="wrap pt-24 lg:pt-36">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 sm:mb-12">
        <h2 className="text-[clamp(2.5rem,1.4rem+4.4vw,5.4rem)]! leading-[1]!">Just arrived</h2>
        <Link to="/products?sort=newest" className="link inline-flex min-h-11 items-center">See everything new</Link>
      </div>
      {error ? <Failed error={error} retry={refetch} /> : isLoading ? <GridSkeleton count={4} /> : <Mosaic products={data.products} />}
    </section>
  );
}

/** The most bought products, from real orders. Hidden until enough have sold to fill a row. */
function BestSellers() {
  const { data } = useProductsQuery({ bestselling: true, sort: "popular", limit: 4 });
  if (!data || data.products.length < 4) return null;
  return (
    <section className="wrap pt-24 lg:pt-36">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 sm:mb-12">
        <h2>What people buy most</h2>
        <Link to="/products?sort=popular" className="link inline-flex min-h-11 items-center">See all best sellers</Link>
      </div>
      <ProductGrid products={data.products} />
    </section>
  );
}

/** The products marked as featured in the admin area. */
function Picks() {
  const { data } = useProductsQuery({ featured: true, sort: "popular", limit: 12 });
  if (!data?.products.length) return null;
  return <section className="pt-28 lg:pt-44"><Rail title="The ones we'd keep ourselves" products={data.products} /></section>;
}

function Story() {
  return (
    <section className="mt-28 bg-[#dbae89] lg:mt-44">
      <div className="mx-auto grid max-w-[110rem] lg:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-16 sm:px-8 lg:px-12 lg:py-28 2xl:pl-[max(3rem,calc((100vw-90rem)/2+3rem))]">
          <h2 className="text-[clamp(2.5rem,1.4rem+4.1vw,5.2rem)]! leading-[1]!">A small range, and a plain answer about every piece in it.</h2>
          <div className="mt-10 grid max-w-3xl gap-x-10 gap-y-5 text-lg sm:grid-cols-2 lg:mt-14">
            <p>We sell things that earn their place: lamps you can read by, bowls that stack, baskets that carry weight.</p>
            <p>Each page tells you what a piece is made of, how big it is and how to look after it, so you know what you're getting before it arrives.</p>
          </div>
          <Link to="/about" className="btn btn-plain mt-10 self-start">Read our story</Link>
        </div>
        {/* Below lg the box is as wide, for its height, as the picture plus the room Drift needs to move, so nothing is cut off at the sides. */}
        <Drift className="aspect-[77/85] lg:aspect-auto lg:min-h-[48rem]"><Picture name="story" sizes="(min-width: 64rem) 45vw, 100vw" /></Drift>
      </div>
    </section>
  );
}

function Facts() {
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  if (!settings) return null;
  const facts = [
    [DeliveryIcon, "Delivery", settings.freeShippingThreshold ? `${money(settings.shippingFee)}, or free from ${money(settings.freeShippingThreshold)}.` : `${money(settings.shippingFee)} per order.`],
    [ReturnIcon, "Returns", `Send things back within ${settings.returnWindowDays} days of delivery.`],
    [PaymentIcon, "Payment", settings.cardEnabled && settings.codEnabled ? "Pay by card, or in cash when it arrives." : settings.cardEnabled ? "Pay securely by card." : "Pay in cash when your order arrives."],
  ];
  return (
    <section className="wrap py-20 lg:py-28" aria-label="Good to know">
      <dl className="grid gap-y-12 sm:grid-cols-3">
        {facts.map(([Icon, term, text], i) => (
          <div key={term} className="flex items-start gap-6 border-ink/15 sm:block sm:px-8 sm:not-first:border-l sm:first:pl-0 lg:px-14">
            <dt className="contents">
              <span ref={unveil} className="drawn block text-forest sm:-ml-2" style={{ "--i": i }}><Icon className="size-20 sm:size-24 lg:size-28" card={term === "Payment" ? settings.cardEnabled : undefined} /></span>
              <span className="hidden font-display text-[2rem] leading-tight tracking-[-0.015em] sm:mt-7 sm:block">{term}</span>
            </dt>
            <dd className="max-w-[32ch] text-lg text-ink-soft sm:mt-2">
              <span aria-hidden="true" className="mb-1 block font-display text-[1.75rem] leading-tight text-ink sm:hidden">{term}</span>
              {text}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Home() {
  useTitle("");
  return (
    <>
      <Hero />
      <Promo />
      <Departments />
      <NewArrivals />
      <BestSellers />
      <ShopTheRoom />
      <Picks />
      <Story />
      <Facts />
    </>
  );
}
