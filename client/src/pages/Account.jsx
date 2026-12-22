import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { AddressFields, emptyAddress } from "../components/AddressFields.jsx";
import { GridSkeleton, ProductGrid, ProductImage } from "../components/products.jsx";
import { Dialog } from "../components/Sheet.jsx";
import { Button, Empty, Failed, Field, formatDate, Loading, Pages, Status } from "../components/ui.jsx";
import { useForm, useMoney, useSignOut, useTitle, useUser } from "../hooks/index.js";
import {
  errorMessage, useChangePasswordMutation, useDeleteAccountMutation, useExportDataMutation, useNotificationsQuery, useOrdersQuery,
  useReadNotificationsMutation, useRemoveAddressMutation, useReturnsQuery, useSaveAddressMutation, useUpdateProfileMutation, useWishlistQuery,
} from "../services/api.js";
import { signedIn, signedOut, userPatched } from "../store/authSlice.js";

export function Orders() {
  useTitle("Your orders");
  const money = useMoney();
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useOrdersQuery(page, { refetchOnMountOrArgChange: true });
  return (
    <div>
      <h1 className="mb-10 text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Your orders</h1>
      {error ? <Failed error={error} retry={refetch} /> : isLoading ? <Loading label="Loading orders" /> : !data.orders.length ? (
        <Empty title="No orders yet" to="/products" action="Shop all"><p>Once you order something, you can follow it here.</p></Empty>
      ) : (
        <>
          <ul className="border-t border-ink/15">
            {data.orders.map((o) => (
              <li key={o._id} className="group relative flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ink/15 py-5">
                <div className="flex shrink-0 -space-x-6">
                  {o.items.slice(0, 3).map((i, n) => <span key={i._id || n} className="block aspect-4/5 w-14 overflow-hidden border-2 border-ivory bg-sand"><ProductImage image={{ url: i.image }} name="" /></span>)}
                </div>
                <div className="min-w-0 grow basis-52">
                  <Link to={`/account/orders/${o._id}`} className="font-display text-xl underline-offset-4 after:absolute after:inset-0 group-hover:underline">Order {o.orderNumber}</Link>
                  <p className="truncate text-sm text-ink-soft">{formatDate(o.createdAt)}. {o.items.map((i) => (i.variantLabel ? `${i.name} (${i.variantLabel})` : i.name)).join(", ")}</p>
                </div>
                <Status status={o.status} /><span className="font-medium">{money(o.total)}</span>
              </li>
            ))}
          </ul>
          <Pages page={data.page} pages={data.pages} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function MyReturns() {
  useTitle("Your returns");
  const money = useMoney();
  const { data, error, isLoading, refetch } = useReturnsQuery(undefined, { refetchOnMountOrArgChange: true });
  return (
    <div>
      <h1 className="mb-10 text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Your returns</h1>
      {error ? <Failed error={error} retry={refetch} /> : isLoading ? <Loading label="Loading returns" /> : !data.length ? (
        <Empty title="No returns" to="/account" action="See your orders"><p>To send something back, open its order and choose “Request a return”.</p></Empty>
      ) : (
        <ul className="border-t border-ink/15">
          {data.map((r) => (
            <li key={r._id} className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-b border-ink/15 py-5">
              <div>
                <p className="font-display text-xl">{r.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
                <p className="mt-1 text-sm text-ink-soft">Requested on {formatDate(r.createdAt)}{r.order && <> for <Link className="link" to={`/account/orders/${r.order._id}`}>order {r.order.orderNumber}</Link></>}</p>
                {r.staffNote && <p className="mt-2 max-w-prose">{r.staffNote}</p>}
              </div>
              <div className="flex items-center gap-5"><Status status={r.status} /><span className="font-medium">{money(r.refundAmount)}</span></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Notifications() {
  useTitle("Notifications");
  const { data, error, isLoading, refetch } = useNotificationsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [read] = useReadNotificationsMutation();
  const unread = data?.unread || 0;
  return (
    <div>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Notifications</h1>
        {unread > 0 && <Button variant="plain" onClick={() => read()}>Mark all as read</Button>}
      </div>
      {error ? <Failed error={error} retry={refetch} /> : isLoading ? <Loading /> : !data.notifications.length ? (
        <Empty title="Nothing new"><p>Order updates and messages from us appear here.</p></Empty>
      ) : (
        <ul className="border-t border-ink/15">
          {data.notifications.map((n) => (
            <li key={n._id} className={`relative border-b border-ink/15 py-5 pl-6 ${n.isRead ? "" : "before:absolute before:left-0 before:top-7 before:size-2.5 before:rounded-full before:bg-clay"}`}>
              <p className={n.isRead ? "" : "font-medium"}>{n.link ? <Link to={n.link} className="hover:underline">{n.title}</Link> : n.title}{!n.isRead && <span className="sr-only"> (unread)</span>}</p>
              {n.body && <p className="mt-1 whitespace-pre-line">{n.body}</p>}
              <p className="mt-1 text-sm text-ink-soft">{formatDate(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Profile() {
  useTitle("Profile");
  const user = useUser();
  const dispatch = useDispatch();
  const [save, { isLoading }] = useUpdateProfileMutation();
  const form = useForm({ name: user.name, phone: user.phone });
  const submit = async (e) => {
    e.preventDefault();
    try {
      dispatch(userPatched((await save(form.values).unwrap()).user));
      toast.success("Profile saved.");
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <div>
      <h1 className="mb-10 text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Profile</h1>
      <form onSubmit={submit} noValidate className="grid max-w-lg gap-5">
        <Field label="Name" autoComplete="name" {...form.field("name")} />
        <Field label="Phone number" optional type="tel" autoComplete="tel" {...form.field("phone")} />
        <Field label="Email address" value={user.email} readOnly className="opacity-75" hint="Contact us to change your email address." />
        <Button type="submit" busy={isLoading} className="justify-self-start">Save profile</Button>
      </form>
    </div>
  );
}

function AddressForm({ address, onDone }) {
  const dispatch = useDispatch();
  const [save, { isLoading }] = useSaveAddressMutation();
  const form = useForm({ label: "", isDefault: false, ...emptyAddress, ...address });
  const submit = async (e) => {
    e.preventDefault();
    const { label, isDefault, fullName, phone, address: street, city, postalCode, country } = form.values;
    try {
      const { addresses } = await save({ id: address?._id, label, isDefault, fullName, phone, address: street, city, postalCode, country }).unwrap();
      dispatch(userPatched({ addresses }));
      toast.success("Address saved.");
      onDone();
    } catch (error) {
      form.fail(error);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Label" optional hint="For example, Home or Work." {...form.field("label")} />
      <AddressFields form={form} />
      <label className="flex min-h-10 items-center gap-3">
        <input type="checkbox" className="size-5 accent-forest" checked={form.values.isDefault} onChange={(e) => form.set("isDefault", e.target.checked)} />
        Use this address by default
      </label>
      <Button type="submit" busy={isLoading}>Save address</Button>
    </form>
  );
}

export function Addresses() {
  useTitle("Addresses");
  const user = useUser();
  const dispatch = useDispatch();
  const [remove] = useRemoveAddressMutation();
  const [editing, setEditing] = useState(null);
  const onRemove = async (id) => {
    try {
      dispatch(userPatched({ addresses: (await remove(id).unwrap()).addresses }));
      toast.success("Address removed.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <div>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Addresses</h1>
        <Button variant="plain" onClick={() => setEditing({})}>Add an address</Button>
      </div>
      {!user.addresses.length && <Empty title="No saved addresses"><p>Save one to check out faster.</p></Empty>}
      <ul className="grid gap-4 sm:grid-cols-2">
        {user.addresses.map((a) => (
          <li key={a._id} className="card flex flex-col p-6">
            <p className="font-display text-xl">{a.label || a.fullName}{a.isDefault && <span className="font-sans text-base text-ink-soft"> (default)</span>}</p>
            <address className="mt-2 not-italic text-ink-soft">{a.fullName}<br />{a.address}<br />{a.city} {a.postalCode}<br />{a.country}<br />{a.phone}</address>
            <div className="mt-auto flex gap-5 pt-4">
              <button type="button" className="link min-h-10" onClick={() => setEditing(a)}>Edit</button>
              <button type="button" className="link min-h-10" onClick={() => onRemove(a._id)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? "Edit address" : "Add an address"}>
        <AddressForm address={editing} onDone={() => setEditing(null)} />
      </Dialog>
    </div>
  );
}

export function Security() {
  useTitle("Password and privacy");
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [change, { isLoading }] = useChangePasswordMutation();
  const onLogout = useSignOut();
  const [exportData, { isLoading: exporting }] = useExportDataMutation();
  const [remove, { isLoading: removing }] = useDeleteAccountMutation();
  const [confirming, setConfirming] = useState(false);
  const form = useForm({ currentPassword: "", newPassword: "" });
  const deletion = useForm({ password: "" });

  const onChange = async (e) => {
    e.preventDefault();
    try {
      dispatch(signedIn(await change(form.values).unwrap()));
      form.setValues({ currentPassword: "", newPassword: "" });
      toast.success("Password changed. Other devices are signed out.");
    } catch (error) {
      form.fail(error);
    }
  };
  const onExport = async () => {
    try {
      const data = await exportData().unwrap();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: "my-data.json" }).click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const onDelete = async (e) => {
    e.preventDefault();
    try {
      const { message } = await remove(deletion.values).unwrap();
      navigate("/");
      dispatch(signedOut());
      toast.success(message);
    } catch (error) {
      deletion.fail(error);
    }
  };

  return (
    <div className="grid max-w-lg gap-16">
      <section>
        <h1 className="mb-10 text-[clamp(2.2rem,1.6rem+2vw,3.4rem)]!">Password and privacy</h1>
        <form onSubmit={onChange} noValidate className="grid gap-5">
          <Field label="Current password" type="password" autoComplete="current-password" {...form.field("currentPassword")} />
          <Field label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." {...form.field("newPassword")} />
          <Button type="submit" busy={isLoading} className="justify-self-start">Change password</Button>
        </form>
      </section>
      <section>
        <h2 className="mb-3 text-3xl!">Sign out</h2>
        <Button variant="plain" onClick={onLogout}>Sign out</Button>
      </section>
      <section>
        <h2 className="mb-3 text-3xl!">Your data</h2>
        <p className="mb-5 text-ink-soft">Download everything we store about you: your profile, orders, returns and reviews.</p>
        <Button variant="plain" busy={exporting} onClick={onExport}>Download my data</Button>
      </section>
      <section>
        <h2 className="mb-3 text-3xl!">Delete your account</h2>
        <p className="mb-5 text-ink-soft">This removes your profile, addresses, wishlist and sign-in. We keep past orders because tax rules require it.</p>
        <Button variant="plain" onClick={() => setConfirming(true)}>Delete account</Button>
      </section>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Delete your account?">
        <p className="mb-5 text-ink-soft">This can't be undone.</p>
        <form onSubmit={onDelete} noValidate className="grid gap-5">
          <Field label="Your password" type="password" autoComplete="current-password" hint="Leave this empty if you only sign in with Google." {...deletion.field("password")} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" busy={removing}>Delete account</Button>
            <Button variant="plain" onClick={() => setConfirming(false)}>Keep account</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function Wishlist() {
  useTitle("Wishlist");
  const { data, error, isLoading, refetch } = useWishlistQuery();
  useEffect(() => { refetch(); }, [refetch]);
  return (
    <div className="wrap pt-10 lg:pt-16">
      <h1 className="mb-10 lg:mb-14">Wishlist</h1>
      {error ? <Failed error={error} retry={refetch} /> : isLoading ? <GridSkeleton count={4} /> : data?.length ? <ProductGrid products={data} /> : (
        <Empty title="Nothing saved yet" to="/products" action="Shop all"><p>Press the heart on a product to keep it here.</p></Empty>
      )}
    </div>
  );
}
