import { X } from "lucide-react";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { ProductImage, useCartAdd } from "../components/products.jsx";
import { toneOf } from "../components/tones.js";
import { Button, Empty, Loading, Price } from "../components/ui.jsx";
import { useProductsById, useTitle } from "../hooks/index.js";
import { compareCleared, compareToggled } from "../store/shelfSlice.js";

const FIRST = "sticky left-0 z-1 bg-ivory pr-4 text-left align-top font-normal text-ink-soft";

function Head({ product }) {
  const dispatch = useDispatch();
  const { left, add, choose } = useCartAdd(product);
  return (
    <th scope="col" className="pb-6 pr-4 text-left align-top font-normal sm:pr-8">
      <div className="flex h-full flex-col">
        <div className="relative aspect-4/5 max-w-64 overflow-hidden" style={{ backgroundColor: toneOf(product).paper }}>
          <ProductImage image={product.images?.[0]} name="" eager />
          <button type="button" className="icon-btn absolute! right-1.5 top-1.5 bg-white/85 hover:bg-white!" onClick={() => dispatch(compareToggled(product._id))} aria-label={`Take ${product.name} out of the comparison`}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>
        </div>
        <Link to={`/products/${product.slug}`} className="mt-4 font-display text-xl leading-tight underline-offset-4 hover:underline sm:text-2xl">{product.name}</Link>
        <Price price={product.priceFrom ?? product.price} from={product.priceFrom != null} compareAt={product.compareAtPrice} className="mt-1.5" />
        <div className="mt-4">{left > 0 ? <Button className="min-h-11! px-4! text-sm!" onClick={() => add(1)}>{choose ? "Choose options" : "Add to cart"}<span className="sr-only">: {product.name}</span></Button> : <p className="flex min-h-11 items-center text-sm text-ink-soft">{product.stock ? "All in your cart" : "Sold out"}</p>}</div>
      </div>
    </th>
  );
}

/** Every specification that at least one of the products has, in the order they are first mentioned. */
function rowsOf(products) {
  const labels = [...new Set(products.flatMap((p) => (p.specs || []).map((s) => s.label)))];
  return [
    ["Availability", products.map((p) => (p.stock === 0 ? "Sold out" : p.stock <= 5 ? `Only ${p.stock} left` : "In stock"))],
    ["Rating", products.map((p) => (p.ratingCount ? `${p.ratingAverage.toFixed(1)} of 5 (${p.ratingCount})` : "No reviews yet"))],
    ["Category", products.map((p) => p.category?.name)],
    ...labels.map((label) => [label, products.map((p) => p.specs?.find((s) => s.label === label)?.value)]),
  ];
}

export default function Compare() {
  useTitle("Compare products");
  const dispatch = useDispatch();
  const ids = useSelector((s) => s.shelf.compare);
  const products = useProductsById(ids);
  const [onlyDifferent, setOnlyDifferent] = useState(false);
  const rows = rowsOf(products).filter(([, values]) => !onlyDifferent || new Set(values).size > 1);
  return (
    <div className="wrap pt-10 lg:pt-16">
      <h1 className="mb-8 lg:mb-10">Compare</h1>
      {!ids.length ? (
        <Empty title="Nothing to compare yet" to="/products" action="Shop all"><p>Press the scales on a product to add it here. You can compare up to four.</p></Empty>
      ) : !products.length ? (
        <Loading label="Loading products" />
      ) : (
        <>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-4.5 accent-forest" checked={onlyDifferent} onChange={(e) => setOnlyDifferent(e.target.checked)} /> Only show what differs</label>
            <button type="button" className="link min-h-11" onClick={() => dispatch(compareCleared())}>Clear all</button>
          </div>
          <div className="relative -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label="Comparison table">
            <table className="w-full table-fixed border-collapse" style={{ minWidth: `${6.5 + products.length * 10.5}rem` }}>
              <colgroup><col className="w-26 sm:w-44" />{products.map((p) => <col key={p._id} />)}</colgroup>
              <thead><tr><td className={FIRST} />{products.map((p) => <Head key={p._id} product={p} />)}</tr></thead>
              <tbody>
                {rows.map(([label, values]) => (
                  <tr key={label} className="border-t border-ink/12">
                    <th scope="row" className={`${FIRST} py-4`}>{label}</th>
                    {values.map((value, i) => <td key={products[i]._id} className="py-4 pr-4 align-top wrap-break-word sm:pr-8">{value || <span className="text-ink-soft">Not listed</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {products.length === 1 && <p className="mt-8">Add at least one more product to see how they differ. <Link to="/products" className="link">Shop all</Link></p>}
        </>
      )}
    </div>
  );
}
