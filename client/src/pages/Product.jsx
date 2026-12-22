import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { Link, useLocation, useParams } from "react-router-dom";
import { BuyBox, Promises, useVariant } from "../components/buy.jsx";
import { workingDays } from "../components/cart.jsx";
import { CompareButton } from "../components/CompareButton.jsx";
import { ProductGallery } from "../components/ProductGallery.jsx";
import { ProductGrid, ProductImage, useCartAdd } from "../components/products.jsx";
import { roomOf, ROOMS } from "../components/rooms.js";
import { RecentlyViewed } from "../components/shelf.jsx";
import { Room } from "../components/ShopTheRoom.jsx";
import { Button, Failed, Field, Fold, formatDate, Price, Stars } from "../components/ui.jsx";
import { useForm, useMoney, useTitle, useUser } from "../hooks/index.js";
import { useProductQuery, useReviewMutation, useSettingsQuery } from "../services/api.js";
import { viewed } from "../store/shelfSlice.js";
import { NotFound } from "./Info.jsx";

function ReviewForm({ product }) {
  const user = useUser();
  const [send, { isLoading }] = useReviewMutation();
  const form = useForm({ rating: 0, comment: "" });
  if (!user) return <p className="mt-6"><Link className="link" to="/login">Sign in</Link> to review something you bought.</p>;
  const submit = async (e) => {
    e.preventDefault();
    if (!form.values.rating) return form.setErrors({ rating: "Choose a rating." });
    try {
      toast.success((await send({ id: product._id, ...form.values }).unwrap()).message);
      form.setValues({ rating: 0, comment: "" });
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="mt-8 grid max-w-md gap-4">
      <h3>Write a review</h3>
      <Field label="Rating" as="select" {...form.field("rating")} onChange={(e) => form.set("rating", Number(e.target.value))}>
        <option value={0}>Choose a rating</option>
        {[["Excellent", 5], ["Good", 4], ["Fine", 3], ["Poor", 2], ["Bad", 1]].map(([label, n]) => <option key={n} value={n}>{n} - {label}</option>)}
      </Field>
      <Field label="Review" optional as="textarea" rows={4} maxLength={2000} {...form.field("comment")} />
      <Button type="submit" variant="plain" busy={isLoading} className="justify-self-start">Publish review</Button>
    </form>
  );
}

function DeliveryText() {
  const money = useMoney();
  const { data: settings } = useSettingsQuery();
  if (!settings) return null;
  return (
    <div className="grid gap-3 text-ink-soft">
      <p>Standard delivery usually takes {workingDays(settings.standardMinDays, settings.standardMaxDays)} once sent, and costs {money(settings.shippingFee)} per order{settings.freeShippingThreshold ? `, or nothing from ${money(settings.freeShippingThreshold)}` : ""}.</p>
      {settings.expressEnabled && <p>Express delivery usually takes {workingDays(settings.expressMinDays, settings.expressMaxDays)} once sent, and costs {money(settings.expressFee)}. Choose it at checkout.</p>}
      <p>You can follow your order from your account or with its number.</p>
      <p>Changed your mind? You have {settings.returnWindowDays} days after delivery to ask for a return. <Link to="/returns-policy" className="link text-ink">How returns work</Link></p>
    </div>
  );
}

/** Follows along on a phone once the main button has scrolled away. */
function BuyBar({ product, variant, watch }) {
  const { left, add } = useCartAdd(product, variant);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!watch.current) return undefined;
    const watcher = new IntersectionObserver(([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    watcher.observe(watch.current);
    return () => watcher.disconnect();
  }, [watch, product._id, left > 0]);
  if (left <= 0) return null;
  return (
    <div inert={!shown} className={`fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-ink/12 bg-ivory px-5 py-3 transition-transform duration-400 ease-soft lg:hidden ${shown ? "" : "translate-y-full"}`}>
      <div className="min-w-0 grow">
        <p className="truncate font-display text-lg leading-tight">{product.name}{variant && <span className="font-sans text-sm"> {variant.values.join(" / ")}</span>}</p>
        <Price price={variant?.price ?? product.price} className="text-sm" />
      </div>
      <Button className="min-h-12! shrink-0 px-5!" onClick={() => add(1)}>Add to cart</Button>
    </div>
  );
}

const FRAME = "mx-auto grid max-w-[110rem] lg:grid-cols-[1.12fr_1fr]";
const SIDE = "px-5 pt-8 sm:px-8 lg:px-14 lg:pt-10 xl:px-20 2xl:pr-[max(3rem,calc((100vw-90rem)/2+3rem))]";
/** Until the product has loaded, the card that was pressed already gives us its picture and name. */
const Waiting = ({ card }) => (
  <div role="status" className={FRAME}>
    <span className="sr-only">Loading product</span>
    <div className={`aspect-4/5 overflow-hidden ${card ? "[view-transition-name:product-picture]" : "skeleton"}`} style={{ backgroundColor: card?.paper }}>{card && <ProductImage image={card.image} name="" eager />}</div>
    <div className={`grid content-start gap-5 ${SIDE}`}>
      {card ? <p className="mt-11 text-balance font-display text-[clamp(2.6rem,1.6rem+3vw,4.6rem)] leading-[1.02] tracking-[-0.025em]">{card.name}</p> : <div className="skeleton mt-11 h-14 w-4/5" />}
      <div className="skeleton h-7 w-1/3" /><div className="skeleton h-28" /><div className="skeleton h-13" />
    </div>
  </div>
);

export default function Product() {
  const { slug } = useParams();
  const card = useLocation().state?.card;
  const { data, error, isLoading, refetch } = useProductQuery(slug);
  const buttons = useRef(null);
  useTitle(data?.product.name || "Product");
  const dispatch = useDispatch();
  const choice = useVariant(data?.product);
  const id = data?.product._id;
  useEffect(() => {
    if (id) dispatch(viewed(id));
  }, [id, dispatch]);

  if (isLoading) return <Waiting card={card?.slug === slug ? card : null} />;
  if (error?.status === 404) return <NotFound />;
  if (error) return <div className="wrap py-12"><Failed error={error} retry={refetch} /></div>;

  const { product, reviews, related } = data;
  const category = product.category;
  const room = roomOf(product.slug);
  const { variant } = choice;

  return (
    <>
      <div className={FRAME}>
        <ProductGallery key={product._id} product={product} stacked show={variant?.image ?? (variant ? 0 : null)} />

        <div className={`self-start lg:sticky lg:top-18 ${SIDE}`}>
          <nav aria-label="You are here" className="text-[0.95rem] text-ink-soft">
            <ol className="flex flex-wrap gap-x-2">
              <li><Link to="/products" className="inline-block py-1 underline-offset-4 hover:underline">Shop</Link></li>
              {category && <li className="before:mr-2 before:content-['/']"><Link to={`/products?category=${category.slug}`} className="inline-block py-1 underline-offset-4 hover:underline">{category.name}</Link></li>}
            </ol>
          </nav>
          <h1 className="mt-3 text-[clamp(2.6rem,1.6rem+3vw,4.6rem)]!">{product.name}</h1>
          <Price price={variant?.price ?? product.price} compareAt={variant?.compareAtPrice ?? product.compareAtPrice} className="mt-5 text-2xl" />
          {product.sale && <p className="mt-2 text-clay-dark">{product.sale.name}: {product.sale.percentOff}% off until {new Date(product.sale.endsAt).toLocaleString(undefined, { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}.</p>}
          {product.ratingCount > 0 && <a href="#reviews" className="mt-3 inline-flex min-h-8 items-center"><Stars value={product.ratingAverage} count={product.ratingCount} /></a>}
          <p className="mt-6 max-w-prose whitespace-pre-line text-[1.05rem] leading-relaxed">{product.description}</p>
          <div className="mt-8"><BuyBox product={product} choice={choice} buttonRef={buttons} /></div>
          <CompareButton id={product._id} name={product.name} text className="link mt-3 inline-flex min-h-11 items-center gap-2.5" />
          <Promises className="mt-6 border-t border-ink/15 pt-6" />

          <div className="mt-8 border-t border-ink/15">
            <Fold title="Specifications" open={product.specs?.length > 0}>
              <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-2.5">
                {[...(product.specs || []), { label: "SKU", value: variant?.sku || product.sku }].map(({ label, value }) => (
                  <div key={label} className="contents"><dt className="text-ink-soft">{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </Fold>
            <Fold title="Delivery and returns"><DeliveryText /></Fold>
          </div>
        </div>
      </div>

      {room && (
        <section className="mt-24 lg:mt-36" aria-labelledby="its-room">
          <h2 id="its-room" className="wrap mb-8 sm:mb-10">See it in the {ROOMS[room].title.toLowerCase()}</h2>
          <Room key={product.slug} name={room} start={product.slug} />
        </section>
      )}

      <section id="reviews" className="wrap mt-24 lg:mt-36">
        <div className="grid gap-x-16 gap-y-10 border-t border-ink/15 pt-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2>Reviews</h2>
            {product.ratingCount > 0 && <p className="mt-4"><Stars value={product.ratingAverage} count={product.ratingCount} /></p>}
            {reviews.length === 0 && <p className="mt-4 text-ink-soft">Nobody has reviewed this yet.</p>}
            <ReviewForm product={product} />
          </div>
          <ul className="grid content-start gap-10">
            {reviews.map((r) => (
              <li key={r._id}>
                <Stars value={r.rating} />
                {r.comment && <p className="mt-3 max-w-prose whitespace-pre-line font-display text-2xl leading-snug">{r.comment}</p>}
                <p className="mt-3 text-sm text-ink-soft">{r.authorName}, {formatDate(r.createdAt)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {related.length > 0 && (
        <section className="wrap mt-24 lg:mt-36">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 sm:mb-10">
            <h2>Goes well with it</h2>
            <Link to={`/products?category=${category.slug}`} className="link inline-flex min-h-11 items-center">See all {category.name.toLowerCase()}</Link>
          </div>
          <ProductGrid products={related} />
        </section>
      )}
      <RecentlyViewed except={product._id} className="mt-24 lg:mt-36" />
      <BuyBar product={product} variant={choice.variant} watch={buttons} />
    </>
  );
}
