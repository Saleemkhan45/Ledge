import { lazy, Suspense } from "react";
import { Toaster } from "react-hot-toast";
import { createBrowserRouter, createRoutesFromElements, Outlet, Route, RouterProvider } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { AccountLayout, Layout, RequireUser } from "./components/Layout.jsx";
import { Loading } from "./components/ui.jsx";
import Home from "./pages/Home.jsx";
import Product from "./pages/Product.jsx";
import Products from "./pages/Products.jsx";

const page = (load, name) => lazy(() => load().then((m) => ({ default: name ? m[name] : m.default })));
const auth = () => import("./pages/Auth.jsx");
const account = () => import("./pages/Account.jsx");
const info = () => import("./pages/Info.jsx");

const Cart = page(() => import("./pages/Cart.jsx"));
const Compare = page(() => import("./pages/Compare.jsx"));
const Checkout = page(() => import("./pages/Checkout.jsx"));
const Done = page(() => import("./pages/Track.jsx"), "Done");
const Track = page(() => import("./pages/Track.jsx"), "Track");
const Order = page(() => import("./pages/Order.jsx"));
const [Login, Register, VerifyEmail, ForgotPassword, ResetPassword] = ["Login", "Register", "VerifyEmail", "ForgotPassword", "ResetPassword"].map((n) => page(auth, n));
const [Orders, MyReturns, Notifications, Profile, Addresses, Security, Wishlist] = ["Orders", "MyReturns", "Notifications", "Profile", "Addresses", "Security", "Wishlist"].map((n) => page(account, n));
const [ConfirmNewsletter, Unsubscribe] = ["Confirm", "Unsubscribe"].map((n) => page(() => import("./pages/Newsletter.jsx"), n));
const [About, Contact, Privacy, Terms, Returns, NotFound] = ["About", "Contact", "Privacy", "Terms", "Returns", "NotFound"].map((n) => page(info, n));

const Lazy = () => (
  <Suspense fallback={<div className="wrap min-h-[80vh] py-24"><Loading label="Loading page" /></div>}>
    <Outlet />
  </Suspense>
);

const Shell = () => (
  <ErrorBoundary>
    <Toaster position="bottom-center" toastOptions={{ duration: 5000, style: { background: "#171916", color: "#fff", borderRadius: 3, maxWidth: 460, padding: "12px 18px" }, iconTheme: { primary: "#fff", secondary: "#294c3b" } }} />
    <Outlet />
  </ErrorBoundary>
);

// This kind of router can carry a picture from one page to the next (see `carry` in components/motion.jsx).
const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<Shell />}>
    <Route element={<Layout />}>
      <Route element={<Lazy />}>
        <Route index element={<Home />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:slug" element={<Product />} />
        <Route path="cart" element={<Cart />} />
        <Route path="compare" element={<Compare />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="checkout/done" element={<Done />} />
        <Route path="track" element={<Track />} />

        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />

        <Route element={<RequireUser />}>
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="account" element={<AccountLayout />}>
            <Route index element={<Orders />} />
            <Route path="orders/:id" element={<Order />} />
            <Route path="returns" element={<MyReturns />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
            <Route path="addresses" element={<Addresses />} />
            <Route path="security" element={<Security />} />
          </Route>
        </Route>

        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="returns-policy" element={<Returns />} />
        <Route path="newsletter/confirm" element={<ConfirmNewsletter />} />
        <Route path="newsletter/unsubscribe" element={<Unsubscribe />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Route>
  </Route>,
));

export default function App() {
  return <RouterProvider router={router} />;
}
