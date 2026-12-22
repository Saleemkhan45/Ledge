import { createSlice } from "@reduxjs/toolkit";

const KEY = "cart";
export const MAX_QUANTITY = 99;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved?.items)) return { items: saved.items.filter((i) => i?.product && i.quantity > 0), couponCode: saved.couponCode || "" };
  } catch {
    // A damaged entry is the same as an empty cart
  }
  return { items: [], couponCode: "" };
}
export const saveCart = (cart) => localStorage.setItem(KEY, JSON.stringify(cart));

/** One line per product and, if it has options, per chosen option (its variant). */
export const sameLine = (a, b) => a.product === b.product && (a.variant || null) === (b.variant || null);
export const lineKey = (i) => `${i.product}:${i.variant || ""}`;

/** Holds product IDs, chosen options and quantities. Names and prices always come from the server's quote. */
const cartSlice = createSlice({
  name: "cart",
  initialState: load,
  reducers: {
    itemAdded(state, { payload: { product, variant = null, quantity = 1 } }) {
      const item = state.items.find((i) => sameLine(i, { product, variant }));
      if (item) item.quantity = Math.min(MAX_QUANTITY, item.quantity + quantity);
      else state.items.push({ product, variant: variant || null, quantity });
    },
    quantitySet(state, { payload: { product, variant, quantity } }) {
      const item = state.items.find((i) => sameLine(i, { product, variant }));
      if (item) item.quantity = Math.max(1, Math.min(MAX_QUANTITY, quantity));
    },
    /** Takes `{ product, variant }`. */
    itemRemoved(state, { payload }) {
      state.items = state.items.filter((i) => !sameLine(i, payload));
    },
    couponSet(state, { payload }) {
      state.couponCode = payload;
    },
    cartReplaced(state, { payload }) {
      state.items = payload.map(({ product, variant, quantity }) => ({ product, variant: variant || null, quantity }));
    },
    cartCleared: () => ({ items: [], couponCode: "" }),
  },
});

export const { itemAdded, quantitySet, itemRemoved, couponSet, cartReplaced, cartCleared } = cartSlice.actions;
export default cartSlice.reducer;
export const selectCount = (state) => state.cart.items.reduce((sum, i) => sum + i.quantity, 0);
