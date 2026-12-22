import { modelOf } from "../three/support.jsx";

// Every department has its own colour of paper behind its products. These match the pictures in /media/objects,
// so a page can continue the colour of the picture that stands on it.
const TONES = {
  furniture: { paper: "#d1d1bb" },
  lighting: { paper: "#dbae89" },
  tableware: { paper: "#c9cccb" },
  storage: { paper: "#dbc8bb" },
  "home-decor": { paper: "#657c60", dark: true },
  desk: { paper: "#d9c08c" },
  plants: { paper: "#e3d3c4" },
};
const PLAIN = { paper: "#eeece6" };

export const toneOfCategory = (slug) => TONES[slug] || PLAIN;
/** Your own photographs bring their own background, so they stand on plain sand. */
export const toneOf = (product) => (modelOf(product) ? toneOfCategory(product.category?.slug) : PLAIN);
