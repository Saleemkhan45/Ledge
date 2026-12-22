import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/hedvig-letters-serif";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import App from "./App.jsx";
import { restoreSession, store } from "./store/index.js";

restoreSession();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>
);
