import { ChevronDown, Heart, Menu, Search, ShoppingBag, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import { useSignOut, useStoreName, useUser } from "../hooks/index.js";
import { useCategoriesQuery, useSettingsQuery } from "../services/api.js";
import { selectCount } from "../store/cartSlice.js";
import { panelOpened, panelsClosed } from "../store/uiSlice.js";
import { CategoryPicture } from "./pictures.jsx";
import { CloseButton, Sheet } from "./Sheet.jsx";

const NEW = "/products?sort=newest";
const COLLECTIONS = [["/products", "Shop all"], [NEW, "New arrivals"], ["/products?sort=popular", "Best selling"], ["/products?onSale=true", "Reduced prices"]];
const ICON = { size: 21, strokeWidth: 1.5, "aria-hidden": true };

/** Out of the way while you scroll down, back as soon as you scroll up. */
function useScrolling() {
  const [state, setState] = useState({ top: true, hidden: false });
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6 && y > 40) return;
      const next = { top: y < 40, hidden: y > last && y > 320 };
      last = y;
      setState((s) => (s.top === next.top && s.hidden === next.hidden ? s : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return state;
}

/** Closes something when you press Escape or press outside it. */
function useDismiss(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && close();
    const onDown = (e) => !ref.current?.contains(e.target) && close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [ref, open, close]);
}

function AccountMenu() {
  const user = useUser();
  const signOut = useSignOut();
  const { key } = useLocation();
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  useDismiss(ref, open, close);
  useEffect(close, [key, close]);
  const links = user
    ? [["/account", "Orders"], ["/wishlist", "Wishlist"], ["/account/addresses", "Addresses"], ["/account/profile", "Profile"]]
    : [["/login", "Sign in"], ["/register", "Create an account"], ["/track", "Track an order"]];
  const item = "flex min-h-11 w-full items-center px-5 text-left transition-colors duration-150 hover:bg-sand";
  return (
    <div ref={ref} className="relative" onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && close()}>
      <button type="button" className="icon-btn" aria-label={user ? "Your account" : "Account"} aria-expanded={open} aria-controls="account-menu" onClick={() => setOpen(!open)}><User {...ICON} /></button>
      <div id="account-menu" inert={!open} className={`absolute right-0 top-full w-64 origin-top rounded-ui bg-white py-2 text-ink shadow-lift transition duration-200 ease-soft ${open ? "" : "invisible -translate-y-2 opacity-0"}`}>
        {user && <p className="truncate border-b border-line px-5 pb-3 pt-2 font-display text-lg">{user.name}</p>}
        <ul>{links.map(([to, label]) => <li key={to}><Link to={to} className={item}>{label}</Link></li>)}</ul>
        {user && <button type="button" onClick={signOut} className={`${item} border-t border-line`}>Sign out</button>}
      </div>
    </div>
  );
}

/** Everything in the shop at a glance, under the whole width of the header. */
function ShopMenu({ open, categories, ...props }) {
  const [wanted, setWanted] = useState(false); // the pictures wait until the menu is opened for the first time
  useEffect(() => {
    if (open) setWanted(true);
  }, [open]);
  return (
    <div id="shop-menu" inert={!open} className={`absolute inset-x-0 top-full hidden border-b border-ink/10 bg-ivory text-ink transition-[clip-path,visibility] duration-500 ease-soft lg:block ${open ? "[clip-path:inset(0)]" : "invisible [clip-path:inset(0_0_100%_0)]"}`} {...props}>
      <div className="wrap grid grid-cols-[13rem_1fr] gap-10 pb-12 pt-8">
        <ul>
          {COLLECTIONS.map(([to, label]) => <li key={to}><Link to={to} className="inline-block py-1.5 font-display text-2xl underline-offset-[6px] hover:underline hover:decoration-1">{label}</Link></li>)}
        </ul>
        <ul className="grid auto-cols-fr grid-flow-col gap-4">
          {categories.slice(0, 7).map((c) => (
            <li key={c._id} className="group relative">
              <div className="aspect-4/5 overflow-hidden bg-sand [&>img]:transition-transform [&>img]:duration-1000 [&>img]:ease-soft [&>img]:group-hover:scale-106">{wanted && <CategoryPicture category={c} sizes="150px" />}</div>
              <Link to={`/products?category=${c.slug}`} className="mt-3 block font-medium leading-tight after:absolute after:inset-0">{c.name}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function MobileMenu({ categories }) {
  const dispatch = useDispatch();
  const user = useUser();
  const storeName = useStoreName();
  const open = useSelector((s) => s.ui.panel === "menu");
  const close = () => dispatch(panelsClosed());
  const more = [...COLLECTIONS, ["/wishlist", "Wishlist"], [user ? "/account" : "/login", user ? "Your account" : "Sign in"], ["/track", "Track an order"], ["/about", "About us"], ["/contact", "Contact us"]];
  return (
    <Sheet open={open} onClose={close} side="left" aria-label="Menu">
      <div className="flex min-h-full flex-col pb-10">
        <div className="flex h-18 items-center justify-between pl-6 pr-4">
          <p className="font-display text-[1.75rem] tracking-tight">{storeName}</p>
          <CloseButton onClose={close} label="Close menu" />
        </div>
        <nav aria-label="Categories" className="px-6">
          <ul>
            {categories.map((c, i) => (
              <li key={c._id} className="appear border-b border-ink/12" style={{ "--i": i * 0.4 }}>
                <Link to={`/products?category=${c.slug}`} className="flex min-h-19 items-center gap-5 py-2.5">
                  <span className="block h-14 w-12 shrink-0 overflow-hidden bg-sand"><CategoryPicture category={c} sizes="48px" eager /></span>
                  <span className="font-display text-2xl">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="More" className="mt-6 px-6">
          <ul className="grid grid-cols-2 gap-x-4">{more.map(([to, label]) => <li key={to}><Link to={to} className="flex min-h-11 items-center">{label}</Link></li>)}</ul>
        </nav>
      </div>
    </Sheet>
  );
}

export function Header() {
  const storeName = useStoreName();
  const dispatch = useDispatch();
  const count = useSelector(selectCount);
  const { data: all = [] } = useCategoriesQuery();
  // The settings carry the currency, so a tab that has been open for a while checks them again when you return to it.
  const { data: settings } = useSettingsQuery(undefined, { refetchOnFocus: true, refetchOnReconnect: true, pollingInterval: 300_000, skipPollingIfUnfocused: true });
  const { pathname, search, key } = useLocation();
  const { top, hidden } = useScrolling();

  const [shop, setShop] = useState(false);
  const bar = useRef(null);
  const timer = useRef(0);
  const openedAt = useRef(0);
  const [closeShop] = useState(() => () => {
    clearTimeout(timer.current);
    setShop(false);
  });
  useDismiss(bar, shop, closeShop);
  useEffect(closeShop, [key, closeShop]);
  const soon = (open, delay) => (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (open) openedAt.current = Date.now();
      setShop(open);
    }, delay);
  };

  const categories = all.filter((c) => !c.parent);
  const params = new URLSearchParams(search);
  const links = [...categories.slice(0, 5).map((c) => [`/products?category=${c.slug}`, c.name, params.get("category") === c.slug]), [NEW, "New arrivals", pathname === "/products" && params.get("sort") === "newest" && !params.get("category")]];
  const clear = pathname === "/" && top && !shop;
  const night = useSelector((s) => s.ui.night) && clear;
  const underline = "relative flex h-full items-center whitespace-nowrap text-[0.95rem] after:absolute after:inset-x-0 after:bottom-[calc(50%-0.95rem)] after:h-px after:origin-left after:bg-current after:transition-transform after:duration-300 after:ease-soft hover:after:scale-x-100";

  return (
    <>
      {settings?.announcement && <p className="on-dark bg-forest px-4 py-2.5 text-center text-sm text-white">{settings.announcement}</p>}
      <header ref={bar} onPointerLeave={soon(false, 220)} className={`sticky top-0 z-40 border-b transition-[translate,background-color,border-color,color] duration-400 ease-soft focus-within:translate-y-0 ${clear ? "border-transparent" : "border-ink/10 bg-ivory"} ${night ? "on-dark text-white" : ""} ${hidden && !shop ? "-translate-y-full" : ""}`}>
        <div className="wrap flex h-18 items-center gap-4 xl:gap-10">
          <button type="button" className="icon-btn -ml-2.5 lg:hidden" onClick={() => dispatch(panelOpened("menu"))} aria-label="Menu"><Menu size={24} strokeWidth={1.5} aria-hidden="true" /></button>
          <Link to="/" className="flex min-h-11 items-center font-display text-[1.75rem] leading-none tracking-tight lg:mr-2">{storeName}</Link>
          <nav aria-label="Shop" className="hidden h-full gap-5 lg:flex xl:gap-7">
            <button type="button" aria-expanded={shop} aria-controls="shop-menu" className={`${underline} gap-1 after:right-5! ${shop ? "" : "after:scale-x-0"}`} onPointerEnter={soon(true, 90)} onClick={() => (shop && Date.now() - openedAt.current < 500 ? null : setShop(!shop))}>
              Shop <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" className={`transition-transform duration-300 ${shop ? "rotate-180" : ""}`} />
            </button>
            {links.map(([to, label, on]) => <Link key={to} to={to} aria-current={on ? "page" : undefined} onPointerEnter={soon(false, 180)} className={`${underline} ${on ? "" : "after:scale-x-0"}`}>{label}</Link>)}
          </nav>
          <div className="-mr-2.5 ml-auto flex">
            <button type="button" className="icon-btn" aria-label="Search" onClick={() => dispatch(panelOpened("search"))}><Search {...ICON} /></button>
            <AccountMenu />
            <Link to="/wishlist" className="icon-btn hidden sm:inline-flex" aria-label="Wishlist"><Heart {...ICON} /></Link>
            <button type="button" className="icon-btn" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`} onClick={() => dispatch(panelOpened("cart"))}>
              <ShoppingBag {...ICON} />
              {count > 0 && <span key={count} className="bump absolute right-0 top-0.5 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-forest px-1 text-[0.7rem] font-semibold leading-none text-white in-[.on-dark]:bg-white in-[.on-dark]:text-ink" aria-hidden="true">{count}</span>}
            </button>
          </div>
        </div>
        <ShopMenu open={shop} categories={categories} onPointerEnter={() => clearTimeout(timer.current)} />
      </header>
      <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-30 bg-ink/25 transition-opacity duration-400 max-lg:hidden ${shop ? "" : "opacity-0"}`} />
      <MobileMenu categories={categories} />
    </>
  );
}
