import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/hedvig-letters-serif";
import "./index.css";
import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { api, refreshSession } from "./services/api.js";
import auth, { mayBeSignedIn, sessionChecked, signedOut } from "./store.js";

// Clears everything one person loaded before the next one signs in.
const forgetData = ({ dispatch }) => (next) => (action) => {
  const result = next(action);
  if (signedOut.match(action)) dispatch(api.util.resetApiState());
  return result;
};

const store = configureStore({
  reducer: { auth, [api.reducerPath]: api.reducer },
  middleware: (getDefault) => getDefault().concat(api.middleware, forgetData),
});

setupListeners(store.dispatch); // lets a query notice that its tab is in front again

if (mayBeSignedIn()) {
  refreshSession({ dispatch: store.dispatch, getState: store.getState, signal: new AbortController().signal }, {}).then(() => store.dispatch(sessionChecked()));
}

document.documentElement.style.setProperty("--bar", `${window.innerWidth - document.documentElement.clientWidth}px`);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/+$/, "") || "/"}>
        <App />
      </BrowserRouter>
    </Provider>
  </StrictMode>
);
