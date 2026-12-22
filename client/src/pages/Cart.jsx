import { Link } from "react-router-dom";
import { Promises } from "../components/buy.jsx";
import { CartLines, CouponForm, FreeDelivery, GoneItems, Totals, useCartQuote } from "../components/cart.jsx";
import { Rail } from "../components/products.jsx";
import { RecentlyViewed, SavedForLater } from "../components/shelf.jsx";
import { Empty, Failed, Loading } from "../components/ui.jsx";
import { useTitle } from "../hooks/index.js";
import { useProductsQuery } from "../services/api.js";

function MoreIdeas({ items }) {
  const { data } = useProductsQuery({ featured: true, sort: "popular", limit: 10 });
  const others = (data?.products || []).filter((p) => p.stock > 0 && !items.some((i) => i.product === p._id));
  return others.length > 0 && <section className="mt-28"><Rail title="You might also like" products={others} /></section>;
}

export default function Cart() {
  useTitle("Your cart");
  const { items, quote, error, isFetching, refetch } = useCartQuote();
  const body = !items.length ? (
    <Empty title="Nothing in here yet" to="/products" action="Shop all"><p>Things you add will wait here for you.</p></Empty>
  ) : error && !quote ? (
    <Failed error={error} retry={refetch} />
  ) : !quote ? (
    <Loading label="Loading your cart" />
  ) : (
    <>
      <GoneItems quote={quote} />
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_24rem]">
        <CartLines items={items} quote={quote} className="border-t border-ink/12 self-start" aria-busy={isFetching} />
        <section aria-label="Order total" className="self-start bg-sand p-6 sm:p-8 lg:sticky lg:top-26">
          <h2 className="mb-5 text-[1.75rem]!">Summary</h2>
          <FreeDelivery quote={quote} />
          <div className="mt-5"><Totals quote={quote} /></div>
          <div className="my-7"><CouponForm quote={quote} /></div>
          {quote.issues.length ? (
            <p role="alert" className="font-medium">Fix the items marked in your cart to continue.</p>
          ) : (
            <Link to="/checkout" className="btn btn-primary w-full">Go to checkout</Link>
          )}
          <Promises className="mt-7 border-t border-ink/12 pt-6" />
        </section>
      </div>
    </>
  );
  return (
    <>
      <div className="wrap pt-10 lg:pt-16"><h1 className="mb-10 lg:mb-14">Your cart</h1>{body}<SavedForLater className="mt-20 lg:mt-28" /></div>
      {!items.length && <RecentlyViewed className="mt-24 lg:mt-32" />}
      <MoreIdeas items={items} />
    </>
  );
}
