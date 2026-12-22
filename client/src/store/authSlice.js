import { createSlice } from "@reduxjs/toolkit";

// Only a hint that a refresh is worth trying. It holds no credential.
const HINT = "signed-in";
export const mayBeSignedIn = () => localStorage.getItem(HINT) === "1" || new URLSearchParams(location.search).get("google") === "success";

const authSlice = createSlice({
  name: "auth",
  // The access token lives in memory only, so scripts can't lift it from storage.
  initialState: () => ({ token: null, user: null, ready: !mayBeSignedIn() }),
  reducers: {
    signedIn(state, { payload }) {
      state.token = payload.accessToken;
      state.user = payload.user;
      state.ready = true;
    },
    signedOut(state) {
      state.token = null;
      state.user = null;
      state.ready = true;
    },
    sessionChecked(state) {
      state.ready = true;
    },
    userPatched(state, { payload }) {
      if (state.user) Object.assign(state.user, payload);
    },
  },
});

export const { signedIn, signedOut, sessionChecked, userPatched } = authSlice.actions;
export default authSlice.reducer;

export function rememberHint(isSignedIn) {
  if (isSignedIn) localStorage.setItem(HINT, "1");
  else localStorage.removeItem(HINT);
}
