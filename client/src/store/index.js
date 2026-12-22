import { configureStore, createListenerMiddleware, isAnyOf } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { api, API_ORIGIN, refreshSession } from "../services/api.js";
import auth, { mayBeSignedIn, rememberHint, sessionChecked, signedIn, signedOut } from "./authSlice.js";
import shelf, { looksForgotten, saveShelf } from "./shelfSlice.js";
import ui from "./uiSlice.js";
import cart, { cartCleared, cartReplaced, couponSet, itemAdded, itemRemoved, quantitySet, saveCart } from "./cartSlice.js";

const listener = createListenerMiddleware();

const cartRequest = (token, path, method, items) =>
  fetch(`${API_ORIGIN}/api/v1${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Client": "storefront", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ items }),
  }).then((res) => (res.ok ? res.json() : null));

// On sign-in, the cart filled as a guest joins the one saved with the account.
listener.startListening({
  actionCreator: signedIn,
  effect: async (action, { dispatch, getState, getOriginalState }) => {
    rememberHint(true);
    if (getOriginalState().auth.user) return; // a refresh, not a new sign-in
    const merged = await cartRequest(action.payload.accessToken, "/cart/merge", "POST", getState().cart.items).catch(() => null);
    if (merged) dispatch(cartReplaced(merged.items));
  },
});

listener.startListening({
  actionCreator: signedOut,
  effect: (action, { dispatch, getOriginalState }) => {
    rememberHint(false);
    if (!getOriginalState().auth.user) return;
    dispatch(cartCleared()); // it stays saved with the account
    dispatch(looksForgotten());
    dispatch(api.util.resetApiState());
  },
});

listener.startListening({
  matcher: isAnyOf(itemAdded, quantitySet, itemRemoved, couponSet, cartReplaced, cartCleared),
  effect: async (action, { getState, cancelActiveListeners, delay }) => {
    cancelActiveListeners();
    saveCart(getState().cart);
    if (isAnyOf(cartReplaced, cartCleared, couponSet)(action) || !getState().auth.token) return;
    await delay(400);
    await cartRequest(getState().auth.token, "/cart", "PUT", getState().cart.items).catch(() => null);
  },
});

listener.startListening({
  predicate: (action, now, before) => now.shelf !== before.shelf,
  effect: (action, { getState }) => saveShelf(getState().shelf),
});

export const store = configureStore({
  reducer: { auth, cart, shelf, ui, [api.reducerPath]: api.reducer },
  middleware: (getDefault) => getDefault().prepend(listener.middleware).concat(api.middleware),
});

setupListeners(store.dispatch); // lets a query notice that its tab is in front again

/** Turns the refresh cookie of an earlier visit back into a session. */
export async function restoreSession() {
  if (!mayBeSignedIn()) return;
  await refreshSession({ dispatch: store.dispatch, getState: store.getState, signal: new AbortController().signal }, {});
  store.dispatch(sessionChecked());
}
