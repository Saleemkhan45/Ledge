import { Component, lazy, Suspense } from "react";
import { Toaster } from "react-hot-toast";
import { Route, Routes } from "react-router-dom";
import { Allowed, Layout, Start } from "./components/Layout.jsx";
import { Loading } from "./components/ui.jsx";
import { Account, Login, ResetPassword } from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const catalog = () => import("./pages/Catalog.jsx");
const sales = () => import("./pages/Sales.jsx");
const people = () => import("./pages/People.jsx");
const system = () => import("./pages/System.jsx");

const PAGES = [
  ["orders", "orders.read", page(sales, "Orders")],
  ["orders/:id", "orders.read", page(sales, "Order")],
  ["returns", "returns.read", page(sales, "Returns")],
  ["returns/:id", "returns.read", page(sales, "ReturnDetail")],
  ["payments", "payments.read", page(sales, "Payments")],
  ["products", "products.read", page(catalog, "Products")],
  ["products/new", "products.create", page(catalog, "ProductForm")],
  ["products/:id", "products.read", page(catalog, "ProductForm")],
  ["categories", "categories.manage", page(catalog, "Categories")],
  ["inventory", "inventory.read", page(catalog, "Inventory")],
  ["coupons", "coupons.read", page(catalog, "Coupons")],
  ["timed-sales", "coupons.read", page(catalog, "TimedSales")],
  ["reviews", "reviews.moderate", page(catalog, "Reviews")],
  ["customers", "customers.read", page(people, "Customers")],
  ["customers/:id", "customers.read", page(people, "Customer")],
  ["subscribers", "customers.read", page(people, "Subscribers")],
  ["staff", "staff.manage", page(people, "Staff")],
  ["reports", "reports.read", page(system, "Reports")],
  ["settings", "settings.manage", page(system, "SettingsPage")],
  ["audit", "audit.read", page(system, "AuditLog")],
];
const Notifications = page(system, "Notifications");

class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center" role="alert">
        <h1>This page stopped working</h1>
        <p className="mt-2">Everything you saved is safe.</p>
        <button type="button" className="btn btn-primary mt-5" onClick={() => location.reload()}>Reload page</button>
      </div>
    );
  }
}

const wait = (element) => <Suspense fallback={<Loading />}>{element}</Suspense>;

export default function App() {
  return (
    <ErrorBoundary>
      <Toaster position="bottom-right" containerClassName="toasts" toastOptions={{ duration: 5000, style: { background: "#171916", color: "#fff", borderRadius: 3, maxWidth: 460, padding: "10px 16px" }, success: { iconTheme: { primary: "#d9b872", secondary: "#171916" } } }} />
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route element={<Layout />}>
          <Route index element={<Start><Dashboard /></Start>} />
          {PAGES.map(([path, permission, View]) => <Route key={path} path={path} element={<Allowed permission={permission}>{wait(<View />)}</Allowed>} />)}
          <Route path="notifications" element={wait(<Notifications />)} />
          <Route path="account" element={<Account />} />
          <Route path="*" element={<div className="panel px-6 py-14 text-center"><h1>This page doesn't exist</h1><p className="mt-2 text-ink-soft">Choose another one from the menu.</p></div>} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
