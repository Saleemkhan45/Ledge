import { createSlice } from "@reduxjs/toolkit";

const HINT = "admin-signed-in"; // only says that a refresh is worth trying

const authSlice = createSlice({
  name: "auth",
  initialState: () => ({ token: null, user: null, ready: localStorage.getItem(HINT) !== "1" }),
  reducers: {
    signedIn(state, { payload }) {
      localStorage.setItem(HINT, "1");
      Object.assign(state, { token: payload.accessToken, user: payload.user, ready: true });
    },
    signedOut(state) {
      localStorage.removeItem(HINT);
      Object.assign(state, { token: null, user: null, ready: true });
    },
    sessionChecked(state) {
      state.ready = true;
    },
  },
});

export const { signedIn, signedOut, sessionChecked } = authSlice.actions;
export default authSlice.reducer;
export const mayBeSignedIn = () => localStorage.getItem(HINT) === "1";
