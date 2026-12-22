import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useSignOut, useStoreName, useUser } from "../hooks/index.js";
import { errorMessage, fieldErrors, useCategoriesQuery, useSubscribeMutation } from "../services/api.js";
import { panelsClosed } from "../store/uiSlice.js";
import { CartDrawer } from "./CartDrawer.jsx";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
import { Header } from "./Header.jsx";
import { QuickView } from "./QuickView.jsx";
import { SearchPanel } from "./SearchPanel.jsx";
import { CompareTray } from "./shelf.jsx";
import { Loading } from "./ui.jsx";

const FOOTER = [
  ["Help", [["/track", "Track an order"], ["/returns-policy", "Returns and refunds"], ["/contact", "Contact us"]]],
  ["About", [["/about", "About us"], ["/privacy", "Privacy policy"], ["/terms", "Terms of sale"]]],
];

/** Sign-up for the newsletter. The address is only added once its owner confirms it from the email. */
function NewsletterForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState("");
  const [subscribe, { data, isLoading }] = useSubscribeMutation();
  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem("Enter a valid email address.");
    setProblem("");
    try {
      await subscribe({ email: email.trim() }).unwrap();
    } catch (error) {
      setProblem(fieldErrors(error).email || errorMessage(error));
    }
  };
  if (data) return <p role="status" className="mt-8 max-w-sm text-white/85">{data.message}</p>;
  return (
    <form onSubmit={submit} noValidate className="mt-8 max-w-sm">
      <label htmlFor={id} className="block text-white/85">Our newsletter: new pieces and restocks, about twice a month.</label>
      <div className="mt-3 flex gap-2">
        <input id={id} type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setProblem(""); }} placeholder="Your email address"
          aria-invalid={Boolean(problem)} aria-describedby={problem ? `${id}-problem` : undefined}
          className="input min-h-12! min-w-0 grow border-white/40! bg-white/8! text-white! placeholder:text-white/60! focus:border-white! focus:outline-white!" />
        <button type="submit" disabled={isLoading} className="btn btn-light min-h-12! shrink-0 px-5!">{isLoading ? "Signing up…" : "Sign up"}</button>
      </div>
      {problem && <p id={`${id}-problem`} className="mt-2 text-sm text-white">{problem}</p>}
    </form>
  );
}

function Footer() {
  const storeName = useStoreName();
  const { data: categories = [] } = useCategoriesQuery();
  const shop = [["/products", "Shop all"], ...categories.filter((c) => !c.parent).slice(0, 7).map((c) => [`/products?category=${c.slug}`, c.name])];
  return (
    <footer className="on-dark overflow-hidden bg-forest text-white">
      <div className="wrap grid gap-x-8 gap-y-12 pb-20 pt-20 sm:grid-cols-2 lg:grid-cols-[1.7fr_1.4fr_1fr_1fr]">
        <div>
          <p className="max-w-sm font-display text-[2rem] leading-[1.15] tracking-tight">Good things for the shelf, the desk and the table.</p>
          <NewsletterForm />
        </div>
        {[["Shop", shop], ...FOOTER].map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-xl!">{title}</h2>
            <ul className={`mt-4 ${links.length > 4 ? "grid grid-cols-2 gap-x-6" : ""}`}>
              {links.map(([to, label]) => <li key={to}><Link to={to} className="inline-block py-1.5 text-white/85 underline-offset-4 transition-colors hover:text-white hover:underline">{label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      {/* The store's name, cut off by the edge of the page, however long it is. Its letter box reaches above the letters you can see and, on wide screens, over the newsletter form, so clicks must pass through it. */}
      <p aria-hidden="true" className="wrap pointer-events-none -mb-[0.17em] select-none whitespace-nowrap font-display leading-[0.8] tracking-[-0.05em] text-white/12" style={{ fontSize: `min(33.5rem, ${Math.round(180 / Math.max(4, storeName.length))}vw)` }}>{storeName}</p>
    </footer>
  );
}

export function Layout() {
  const { pathname, key } = useLocation();
  const dispatch = useDispatch();
  const main = useRef(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true }); // tells screen readers the page changed
  }, [pathname]);
  useEffect(() => {
    dispatch(panelsClosed());
  }, [key, dispatch]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 bg-white p-3 focus:not-sr-only focus:absolute">Skip to content</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1} className={`flex-1 outline-none ${pathname === "/" ? "-mt-18" : "pb-28"}`}>
        <div key={pathname.split("/")[1]} className="page"><ErrorBoundary><Outlet /></ErrorBoundary></div>
      </main>
      <Footer />
      <CompareTray />
      <CartDrawer />
      <SearchPanel />
      <QuickView />
    </div>
  );
}

export function RequireUser() {
  const { user, ready } = useSelector((s) => s.auth);
  const location = useLocation();
  if (!ready) return <div className="wrap py-14"><Loading label="Checking your session" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

const ACCOUNT = [["/account", "Orders", true], ["/account/returns", "Returns"], ["/wishlist", "Wishlist"], ["/account/addresses", "Addresses"], ["/account/notifications", "Notifications"], ["/account/profile", "Profile"], ["/account/security", "Password and privacy"]];

export function AccountLayout() {
  const user = useUser();
  const signOut = useSignOut();
  return (
    <div className="wrap grid gap-x-16 gap-y-10 py-10 lg:grid-cols-[15rem_1fr] lg:py-16">
      <div className="self-start lg:sticky lg:top-26">
        <p className="font-display text-2xl leading-tight">{user.name}</p>
        <p className="mt-1 truncate text-sm text-ink-soft">{user.email}</p>
        <nav aria-label="Account" className="no-bar -mx-5 mt-6 flex gap-6 overflow-x-auto border-b border-ink/12 px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:block lg:border-b-0 lg:border-t lg:px-0">
          {ACCOUNT.map(([to, label, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex min-h-12 shrink-0 items-center border-b transition-colors duration-200 lg:border-ink/12 ${isActive ? "border-ink font-medium text-ink lg:border-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>{label}</NavLink>
          ))}
        </nav>
        <button type="button" onClick={signOut} className="link mt-5 hidden min-h-11 text-sm lg:inline-block">Sign out</button>
      </div>
      <Outlet />
    </div>
  );
}
