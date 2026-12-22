import { useProductsQuery } from "../services/api.js";
import { ProductImage } from "./products.jsx";

// The store's own room pictures, in /public/images. Each also has a small version, 720 pixels wide: <name>-720.webp.
const PICTURES = {
  room: [2000, 1084, "Fluted sideboard with a mirror, lamp, vase and candles, between a willow basket and a plant on a stool"],
  kitchen: [1600, 867, "Kitchen table with serving boards, mills, a teapot, plates, glasses, a carafe and bowls"],
  study: [1600, 867, "Study with a bookcase, a hamper, a desk with a lamp and shelf, a dining chair and a plant on a stand"],
  furniture: [1600, 1280, "Oak lounge chair between a stool and a green side table"],
  lighting: [1400, 1500, "Table lamp on a sideboard in the afternoon"],
  tableware: [1200, 1500, "Green teapot, mugs, bowls and a carafe on a wooden table"],
  storage: [1200, 1200, "Shelves with canisters, a clock, a willow basket and a crate"],
  desk: [1200, 1200, "Desk with a jointed lamp, notebooks, a clock and a pen cup"],
  plants: [1200, 1500, "Plant on a stool beside a vase and a watering can"],
  decor: [1600, 1280, "Arched mirror, brass candle holders, a cushion and a vase on a sideboard"],
  story: [1400, 1700, "Stacked bowls and a teapot in low sunlight"],
};
const BY_CATEGORY = { furniture: "furniture", lighting: "lighting", tableware: "tableware", storage: "storage", "home-decor": "decor", desk: "desk", plants: "plants" };

/** One of the pictures above. `sizes` says how wide it is on the page, so that phones load the small version. */
export function Picture({ name, sizes = "100vw", eager = false, decorative = false, className = "", ...props }) {
  const [width, height, alt] = PICTURES[name];
  return (
    <img
      src={`/images/${name}.webp`}
      srcSet={`/images/${name}-720.webp 720w, /images/${name}.webp ${width}w`}
      sizes={sizes}
      width={width}
      height={height}
      alt={decorative ? "" : alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      className={`size-full object-cover ${className}`}
      {...props}
    />
  );
}

function FromProduct({ slug }) {
  const { data } = useProductsQuery({ category: slug, sort: "popular", limit: 1 });
  return data?.products[0] ? <ProductImage image={data.products[0].images?.[0]} name="" /> : null;
}

/** A category's room picture. Categories you add yourself show their best-selling product instead. */
export const CategoryPicture = ({ category, ...props }) =>
  BY_CATEGORY[category.slug] ? <Picture name={BY_CATEGORY[category.slug]} decorative {...props} /> : <FromProduct slug={category.slug} />;
