import { createSlice } from "@reduxjs/toolkit";

const KEY = "shelf";
const MAX_RECENT = 12;
export const MAX_COMPARE = 4;
const EMPTY = { recent: [], compare: [], later: [] };
const isId = (id) => /^[a-f\d]{24}$/.test(id);
const ids = (list, max) => (Array.isArray(list) ? list.filter(isId).slice(0, max) : []);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) return { recent: ids(saved.recent, MAX_RECENT), compare: ids(saved.compare, MAX_COMPARE), later: (saved.later || []).filter((i) => isId(i?.product) && i.quantity > 0).slice(0, 50) };
  } catch {
    // A damaged entry is the same as an empty shelf
  }
  return EMPTY;
}
export const saveShelf = (shelf) => localStorage.setItem(KEY, JSON.stringify(shelf));

/** What this browser remembers besides the cart. Only IDs: names, prices and stock always come from the server. */
const shelfSlice = createSlice({
  name: "shelf",
  initialState: load,
  reducers: {
    viewed(state, { payload }) {
      state.recent = [payload, ...state.recent.filter((id) => id !== payload)].slice(0, MAX_RECENT);
    },
    recentCleared(state) {
      state.recent = [];
    },
    compareToggled(state, { payload }) {
      if (state.compare.includes(payload)) state.compare = state.compare.filter((id) => id !== payload);
      else if (state.compare.length < MAX_COMPARE) state.compare.push(payload);
    },
    compareCleared(state) {
      state.compare = [];
    },
    /** `label` names the chosen option, such as "Oak / Large". */
    savedForLater(state, { payload: { product, variant = null, label = "", quantity } }) {
      const same = (i) => i.product === product && (i.variant || null) === variant;
      state.later = [{ product, variant, label, quantity }, ...state.later.filter((i) => !same(i))].slice(0, 50);
    },
    /** Takes `{ product, variant }`. */
    laterRemoved(state, { payload: { product, variant = null } }) {
      state.later = state.later.filter((i) => !(i.product === product && (i.variant || null) === variant));
    },
    /** After signing out, the next person at this computer shouldn't see what was looked at. */
    looksForgotten: (state) => ({ ...state, recent: [], compare: [] }),
  },
});

export const { viewed, recentCleared, compareToggled, compareCleared, savedForLater, laterRemoved, looksForgotten } = shelfSlice.actions;
export default shelfSlice.reducer;
