import {
  Bell, Boxes, ChartColumn, CreditCard, FileClock, FolderTree, LayoutDashboard, LogOut, Mail, Menu, Package, RotateCcw,
  Settings, ShieldCheck, ShoppingBag, Star, TicketPercent, Timer, Users, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useCan, useStore, useUser } from "../hooks.js";
import { errorMessage, useAuthMutation, useReadQuery } from "../services/api.js";
import { signedOut } from "../store.js";
import { Finder } from "./Finder.jsx";
import { Initials, Loading, Ready } from "./ui.jsx";

const GROUPS = [
  ["Orders", [
    ["Dashboard", "/", LayoutDashboard, "dashboard.read"],
    ["Orders", "/orders", ShoppingBag, "orders.read"],
    ["Returns", "/returns", RotateCcw, "returns.read"],
    ["Payments", "/payments", CreditCard, "payments.read"],
  ]],
  ["Catalogue", [
    ["Products", "/products", Package, "products.read"],
    ["Categories", "/categories", FolderTree, "categories.manage"],
    ["Inventory", "/inventory", Boxes, "inventory.read"],
    ["Coupons", "/coupons", TicketPercent, "coupons.read"],
    ["Timed sales", "/timed-sales", Timer, "coupons.read"],
  ]],
  ["People", [
    ["Customers", "/customers", Users, "customers.read"],
    ["Newsletter", "/subscribers", Mail, "customers.read"],
    ["Reviews", "/reviews", Star, "reviews.moderate"],
    ["Staff and roles", "/staff", ShieldCheck, "staff.manage"],
  ]],
  ["Store", [
    ["Reports", "/reports", ChartColumn, "reports.read"],
    ["Settings", "/settings", Settings, "settings.manage"],
    ["Audit log", "/audit", FileClock, "audit.read"],
  ]],
];
const NAV = GROUPS.flatMap(([, pages]) => pages);
const ROLE_NAMES = { super_admin: "Super admin", manager: "Manager", inventory_staff: "Inventory staff", order_staff: "Order staff", support_staff: "Support staff" };
export const roleName = (role) => ROLE_NAMES[role] || role;

/** Not every role may see the dashboard, so "/" opens the first page this person can use. */
export function Start({ children }) {
  const can = useCan();
  if (can("dashboard.read")) return children;
  const first = NAV.find(([, , , permission]) => can(permission));
  return first ? <Navigate to={first[1]} replace /> : <p>Your account has no access yet. Ask an administrator to give you a role.</p>;
}

export function Allowed({ permission, children }) {
  const can = useCan();
  if (can(permission)) return children;
  return (
    <div className="panel px-6 py-14 text-center">
      <h1>You don&apos;t have access to this page</h1>
      <p className="mt-2 text-ink-soft">Ask a super admin if you need it for your work.</p>
    </div>
  );
}

function Alerts({ unread }) {
  return (
    <NavLink to="/notifications" className={({ isActive }) => `icon-btn hover:bg-white/10! ${isActive ? "bg-white/12" : ""}`} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications">
      <Bell size={19} strokeWidth={1.75} aria-hidden="true" />
      {unread > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-4.5 rounded-full bg-brass px-1 text-center text-xs font-semibold leading-4.5 text-ink">{unread > 99 ? "99+" : unread}</span>}
    </NavLink>
  );
}

function Shell() {
  const user = useUser();
  const store = useStore();
  const can = useCan();
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [send] = useAuthMutation();
  const settings = useReadQuery({ url: "/settings" }, { refetchOnFocus: true, refetchOnReconnect: true }); // money fields need the currency before they are first filled in
  const polled = { pollingInterval: 60_000, skipPollingIfUnfocused: true };
  const { data: alerts } = useReadQuery({ url: "/notifications" }, polled);
  // The same request as the dashboard's own first one, so it is made once.
  const { data: work } = useReadQuery({ url: "/admin/dashboard", days: "30" }, { ...polled, skip: !can("dashboard.read") });
  const counts = work ? { "/orders": [(work.openOrders.confirmed || 0) + (work.openOrders.processing || 0), "to pack"], "/returns": [work.openReturns, "open"] } : {};
  const main = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    setOpen(false);
    if (first.current) first.current = false;
    else {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && !document.querySelector("dialog[open]") && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  const logout = async () => {
    try {
      await send({ url: "/logout" }).unwrap();
      dispatch(signedOut());
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const item = ({ isActive }) =>
    `relative flex min-h-11 items-center gap-3 rounded-ui px-3 transition-colors duration-150 lg:min-h-[1.9rem] lg:[@media(max-height:40rem)]:min-h-[1.68rem] lg:[@media(min-height:46rem)]:min-h-9 ${isActive ? "bg-white/12 font-medium text-white before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:bg-brass" : "text-white/75 hover:bg-white/8 hover:text-white"}`;
  const pages = NAV.filter(([, , , permission]) => can(permission));
  const wordmark = <Link to="/" className="font-display text-[1.7rem] leading-none">{store?.storeName || "Store"}<span className="ml-2 font-sans text-sm text-white/65">admin</span></Link>;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_1fr]">
      <a href="#main" className="sr-only z-50 bg-white p-3 focus:not-sr-only focus:absolute">Skip to content</a>
      <header className="on-dark sticky top-0 z-30 flex h-15 items-center gap-2 bg-forest-dark px-2.5 text-white lg:hidden">
        <button type="button" className="icon-btn hover:bg-white/10!" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="nav" aria-label="Menu">{open ? <X strokeWidth={1.75} aria-hidden="true" /> : <Menu strokeWidth={1.75} aria-hidden="true" />}</button>
        <span className="grow">{wordmark}</span>
        <Alerts unread={alerts?.unread} />
      </header>
      <aside id="nav" className={`${open ? "" : "hidden"} on-dark bg-forest-dark text-white max-lg:fixed max-lg:inset-0 max-lg:top-15 max-lg:z-20 max-lg:overflow-y-auto lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col`}>
        <div className="hidden items-center justify-between pb-2 pl-6 pr-3 pt-3 lg:flex">{wordmark}<Alerts unread={alerts?.unread} /></div>
        <div className="px-3 pb-2 pt-2 lg:pt-0"><Finder pages={pages} can={can} /></div>
        <nav aria-label="Main" className="grow overflow-y-auto px-3 py-1 [scrollbar-color:rgb(255_255_255/0.4)_transparent] [scrollbar-width:thin]">
          {GROUPS.map(([group, all]) => {
            const mine = all.filter(([, , , permission]) => can(permission));
            return mine.length > 0 && (
              <div key={group} role="group" aria-label={group} className="mt-2 border-t border-white/12 pt-2 lg:[@media(max-height:40rem)]:mt-1.5 lg:[@media(max-height:40rem)]:pt-1.5 first:mt-0! first:pt-0! first:border-0">
                {mine.map(([text, to, Icon]) => (
                  <NavLink key={to} to={to} end={to === "/"} className={item}>
                    <Icon size={17} strokeWidth={1.75} aria-hidden="true" /> {text}
                    {counts[to]?.[0] > 0 && <span className="ml-auto min-w-5 rounded-ui bg-brass px-1.5 text-center text-xs font-semibold leading-5 text-ink">{counts[to][0]}<span className="sr-only"> {counts[to][1]}</span></span>}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 border-t border-white/12 px-3 py-2">
          <NavLink to="/account" className="flex min-w-0 grow items-center gap-3 rounded-ui px-2 py-1.5 transition-colors hover:bg-white/8">
            <Initials name={user.name} className="size-8 bg-white/15! text-white!" />
            <span className="min-w-0 leading-snug"><span className="block truncate font-medium">{user.name}</span><span className="block text-sm text-white/65">{roleName(user.role)}</span></span>
          </NavLink>
          <button type="button" className="icon-btn hover:bg-white/10!" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={18} strokeWidth={1.75} aria-hidden="true" /></button>
        </div>
      </aside>
      <main id="main" ref={main} tabIndex={-1} className="min-w-0 px-4 pb-16 pt-7 outline-none sm:px-8 lg:px-10 lg:pt-9">
        <div className="mx-auto max-w-[76rem]"><Ready query={settings}>{() => <Outlet />}</Ready></div>
      </main>
    </div>
  );
}

export function Layout() {
  const { user, ready } = useSelector((s) => s.auth);
  const location = useLocation();
  if (!ready) return <div className="p-8"><Loading rows={3} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Shell />;
}
