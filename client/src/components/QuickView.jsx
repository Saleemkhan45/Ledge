import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useProductQuery } from "../services/api.js";
import { panelsClosed } from "../store/uiSlice.js";
import { BuyBox, useVariant } from "./buy.jsx";
import { ProductGallery } from "./ProductGallery.jsx";
import { CloseButton, Sheet } from "./Sheet.jsx";
import { Failed, Loading, Price, Stars } from "./ui.jsx";
import { useEffect, useState } from "react";

function Contents({ slug }) {
  const { data, error, refetch } = useProductQuery(slug);
  const choice = useVariant(data?.product);
  if (error) return <div className="p-8 pt-16"><Failed error={error} retry={refetch} /></div>;
  if (!data) return <div className="p-8 pt-16"><Loading label="Loading product" rows={5} /></div>;
  const { product } = data;
  return (
    <div className="grid md:grid-cols-2">
      <div className="p-3 md:p-4"><ProductGallery product={product} show={choice.variant?.image ?? (choice.variant ? 0 : null)} /></div>
      <div className="flex flex-col p-6 md:py-14 md:pl-6 md:pr-12">
        {product.category && <p className="text-ink-soft">{product.category.name}</p>}
        <h2 className="mt-1">{product.name}</h2>
        {product.ratingCount > 0 && <p className="mt-3"><Stars value={product.ratingAverage} count={product.ratingCount} /></p>}
        <Price price={choice.variant?.price ?? product.price} compareAt={choice.variant?.compareAtPrice ?? product.compareAtPrice} className="mt-4 text-xl" />
        {product.sale && <p className="mt-1.5 text-clay-dark">{product.sale.name}, until {new Date(product.sale.endsAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })}</p>}
        <p className="mb-8 mt-5 text-ink-soft">{product.description.split("\n")[0]}</p>
        <div className="mt-auto"><BuyBox product={product} choice={choice} /></div>
        <Link to={`/products/${product.slug}`} className="link mt-6 self-start">See all details</Link>
      </div>
    </div>
  );
}

export function QuickView() {
  const dispatch = useDispatch();
  const slug = useSelector((s) => s.ui.quickView);
  const [last, setLast] = useState(slug); // keeps the product in place while the panel closes
  useEffect(() => {
    if (slug) setLast(slug);
  }, [slug]);
  const close = () => dispatch(panelsClosed());
  return (
    <Sheet open={Boolean(slug)} onClose={close} side="center" aria-label="Quick view" className="[--sheet:62rem]">
      <CloseButton onClose={close} label="Close quick view" className="absolute! right-3 top-3 z-20 bg-ivory" />
      {(slug || last) && <Contents key={slug || last} slug={slug || last} />}
    </Sheet>
  );
}
