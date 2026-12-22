import { useState } from "react";
import { useParams } from "react-router-dom";
import { roleName } from "../components/Layout.jsx";
import { Button, Check, Confirm, Dialog, Facts, Field, Filters, formatDate, Initials, Lead, Page, Pages, Panel, Ready, Status, Table, Tag } from "../components/ui.jsx";
import { useAction, useCan, useFilters, useForm, useMoney, useUser } from "../hooks.js";
import toast from "react-hot-toast";
import { errorMessage, useReadQuery, useTextMutation } from "../services/api.js";

export function Customers() {
  const money = useMoney();
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/customers", ...filters });
  return (
    <Page title="Customers">
      <Filters filters={filters} set={set} search="Search by name or email" tabs={{ name: "status", label: "Status", options: [["active", "Active"], ["disabled", "Disabled"]] }} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Customers" rows={data.customers} empty="No customers match." to={(c) => `/customers/${c._id}`} columns={[
              { head: "Name", cell: (c) => <Lead to={`/customers/${c._id}`} title={c.name} media={<Initials name={c.name} />}>{c.email}</Lead> },
              { head: "Since", cell: (c) => formatDate(c.createdAt) },
              { head: "Status", cell: (c) => <Status status={c.isActive ? "active" : "disabled"} /> },
              { head: "Orders", right: true, cell: (c) => c.orders },
              { head: "Ordered for", right: true, cell: (c) => money(c.spent) },
            ]} />
            <Pages data={data} one="customer" many="customers" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

const SUBSCRIBER = { pending: ["Not confirmed yet", "ochre"], subscribed: ["Subscribed", "forest"], unsubscribed: ["Unsubscribed", "stone"] };

/** People who signed up in the store's footer. Only those who confirmed by email count as subscribed. */
export function Subscribers() {
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/subscribers", ...filters });
  const [getText, { isLoading }] = useTextMutation();
  const download = async () => {
    try {
      const url = URL.createObjectURL(new Blob([await getText({ url: "/admin/subscribers.csv" }).unwrap()], { type: "text/csv" }));
      Object.assign(document.createElement("a"), { href: url, download: "newsletter-subscribers.csv" }).click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <Page title="Newsletter" intro="Addresses are added only after their owner confirms from the email we send. Download the confirmed ones to send a newsletter with your email service." actions={<Button variant="plain" busy={isLoading} onClick={download}>Download subscribers (CSV)</Button>}>
      <Filters filters={filters} set={set} search="Search by email" tabs={{ name: "status", label: "Status", options: Object.entries(SUBSCRIBER).map(([k, [name]]) => [k, name]) }} />
      <Ready query={query}>
        {(data) => (
          <>
            <p className="mb-3 text-sm text-ink-soft">{data.counts.subscribed || 0} subscribed, {data.counts.pending || 0} not confirmed yet, {data.counts.unsubscribed || 0} unsubscribed.</p>
            <Table caption="Newsletter subscribers" rows={data.subscribers} empty="No one matches. Sign-ups from the store's footer appear here." columns={[
              { head: "Email", cell: (s) => s.email },
              { head: "Signed up", cell: (s) => formatDate(s.createdAt) },
              { head: "Status", cell: (s) => <Tag tone={SUBSCRIBER[s.status][1]}>{SUBSCRIBER[s.status][0]}</Tag> },
              { head: "Confirmed", cell: (s) => (s.confirmedAt ? formatDate(s.confirmedAt) : "") },
            ]} />
            <Pages data={data} one="subscriber" many="subscribers" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

export function MessageForm({ customer, onDone }) {
  const [run, busy] = useAction();
  const form = useForm({ title: "", body: "" });
  const submit = async (e) => {
    e.preventDefault();
    if (await run({ url: "/admin/messages", body: { ...form.values, ...(customer && { customer }) } }, "Message sent.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <p className="text-ink-soft">It appears under Notifications in {customer ? "their" : "every customer's"} account. No email is sent.</p>
      <Field label="Title" {...form.field("title")} maxLength={140} />
      <Field label="Message" as="textarea" rows={5} {...form.field("body")} maxLength={2000} />
      <Button type="submit" busy={busy}>Send message</Button>
    </form>
  );
}

export function Customer() {
  const { id } = useParams();
  const can = useCan();
  const money = useMoney();
  const query = useReadQuery({ url: `/admin/customers/${id}` });
  const [run, busy] = useAction();
  const [ask, setAsk] = useState(null);
  const [writing, setWriting] = useState(false);
  return (
    <Ready query={query}>
      {({ customer, orders }) => {
        const setActive = (isActive) => run({ url: `/admin/customers/${id}`, method: "PATCH", body: { isActive } }, isActive ? "Account enabled." : "Account disabled.");
        return (
          <Page back={["/customers", "All customers"]} title={customer.name} status={<Status status={customer.isActive ? "active" : "disabled"} />} intro={`Customer since ${formatDate(customer.createdAt)}`} actions={
            <>
              {can("notifications.send") && <Button variant="plain" onClick={() => setWriting(true)}>Send message</Button>}
              {can("customers.update") && (customer.isActive
                ? <Button variant="plain" onClick={() => setAsk({ title: `Disable ${customer.name}?`, text: "They're signed out everywhere and can't sign in until you enable the account again.", action: "Disable account", onYes: async () => { await setActive(false); setAsk(null); } })}>Disable account</Button>
                : <Button busy={busy} onClick={() => setActive(true)}>Enable account</Button>)}
            </>
          }>
            <div className="grid items-start gap-5 lg:grid-cols-[21rem_1fr]">
              <div className="grid gap-5">
                <Panel title="Details">
                  <Facts rows={[["Email", <span key="e" className="break-all">{customer.email}</span>], ["Email confirmed", customer.isVerified ? "Yes" : "No"], customer.phone && ["Phone", customer.phone]]} />
                </Panel>
                {customer.addresses.length > 0 && <Panel title="Addresses">{customer.addresses.map((a) => <address key={a._id} className="border-t border-line py-3 not-italic last:pb-0">{a.fullName}, {a.address}, {a.city} {a.postalCode}, {a.country}</address>)}</Panel>}
              </div>
              <Table caption="Orders of this customer" rows={orders} empty="No orders yet." to={can("orders.read") ? (o) => `/orders/${o._id}` : undefined} columns={[
                { head: "Order", cell: (o) => <Lead to={can("orders.read") && `/orders/${o._id}`} title={o.orderNumber}>{formatDate(o.createdAt)}</Lead> },
                { head: "Status", cell: (o) => <Status status={o.status} /> },
                { head: "Payment", cell: (o) => <Status status={o.paymentStatus} /> },
                { head: "Total", right: true, cell: (o) => money(o.total) },
              ]} />
            </div>
            <Dialog open={writing} onClose={() => setWriting(false)} title={`Message to ${customer.name}`}><MessageForm customer={id} onDone={() => setWriting(false)} /></Dialog>
            <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
          </Page>
        );
      }}
    </Ready>
  );
}

// --- Staff ---

const readable = (permission) => {
  const [area, action] = permission.split(".");
  return `${area[0].toUpperCase()}${area.slice(1)}: ${{ read: "view", create: "add", manage: "manage" }[action] || action}`;
};

function StaffForm({ person, meta, onDone }) {
  const [run, busy] = useAction();
  const form = useForm({ name: person.name || "", email: person.email || "", role: person.role || "order_staff", permissions: person.permissions || [], isActive: person.isActive ?? true });
  const v = form.values;
  const included = meta.rolePermissions[v.role];
  const extras = meta.grantable.filter((p) => !included.includes(p));
  const toggle = (p) => form.set("permissions", v.permissions.includes(p) ? v.permissions.filter((x) => x !== p) : [...v.permissions, p]);
  const submit = async (e) => {
    e.preventDefault();
    const body = { name: v.name, role: v.role, permissions: v.permissions.filter((p) => extras.includes(p)), ...(person._id ? { isActive: v.isActive } : { email: v.email }) };
    if (await run({ url: `/admin/staff${person._id ? `/${person._id}` : ""}`, method: person._id ? "PATCH" : "POST", body }, person._id ? "Access saved." : "Invitation sent.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <Field label="Name" {...form.field("name")} maxLength={80} />
      {!person._id && <Field label="Work email address" type="email" hint="They get a link to choose their own password." {...form.field("email")} />}
      <Field label="Role" as="select" {...form.field("role")}>{meta.roles.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}</Field>
      <details>
        <summary className="w-fit font-medium">What this role can do ({included.length})</summary>
        <ul className="mt-3 columns-2 text-sm leading-7 text-ink-soft">{included.map((p) => <li key={p}>{readable(p)}</li>)}</ul>
      </details>
      {extras.length > 0 && (
        <details open={v.permissions.some((p) => extras.includes(p))}>
          <summary className="w-fit font-medium">Give extra permissions</summary>
          <div className="mt-2 grid sm:grid-cols-2">{extras.map((p) => <Check key={p} label={readable(p)} checked={v.permissions.includes(p)} onChange={() => toggle(p)} />)}</div>
        </details>
      )}
      {person._id && <Check label="Can sign in" {...form.check("isActive")} />}
      <Button type="submit" busy={busy}>{person._id ? "Save access" : "Send invitation"}</Button>
    </form>
  );
}

export function Staff() {
  const me = useUser();
  const query = useReadQuery({ url: "/admin/staff" });
  const [run, busy] = useAction();
  const [editing, setEditing] = useState(null);
  const [ask, setAsk] = useState(null);
  const resetMfa = (s) => setAsk({
    title: `Reset two-step login for ${s.name}?`, text: "Do this only if you're sure it's really them asking. They're signed out and set it up again the next time they sign in.", action: "Reset two-step login",
    onYes: async () => { await run({ url: `/admin/staff/${s._id}/reset-mfa` }, "Two-step login is reset."); setAsk(null); },
  });
  return (
    <Page title="Staff and roles" intro="Give people only the access their work needs. Changes apply at once." actions={<Button onClick={() => setEditing({})}>Invite someone</Button>}>
      <Ready query={query}>
        {({ staff, ...meta }) => (
          <>
            <Table caption="Staff" rows={staff} columns={[
              { head: "Name", cell: (s) => <Lead title={s.name} media={<Initials name={s.name} />}>{s.email}</Lead> },
              { head: "Role", cell: (s) => <>{roleName(s.role)}{s.permissions.length > 0 && <span className="block text-sm text-ink-soft">{s.permissions.length} extra</span>}</> },
              { head: "Status", cell: (s) => <Status status={!s.isActive ? "disabled" : s.hasSignedUp ? "active" : "invited"} /> },
              { head: "Two-step login", cell: (s) => (s.mfaEnabled ? <Tag tone="forest">On</Tag> : <Tag>Not set up</Tag>) },
              { head: "Actions", hideHead: true, right: true, cell: (s) => (s._id === me.id ? <span className="text-ink-soft">You</span> : (
                <span className="inline-flex flex-wrap gap-4">
                  {!s.hasSignedUp && <button type="button" className="link" disabled={busy} onClick={() => run({ url: `/admin/staff/${s._id}/invite` }, "Invitation sent.")}>Send again</button>}
                  {s.mfaEnabled && <button type="button" className="link" onClick={() => resetMfa(s)}>Reset two-step login</button>}
                  <button type="button" className="link" onClick={() => setEditing(s)}>Edit<span className="sr-only"> {s.name}</span></button>
                </span>
              )) },
            ]} />
            <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? `Access of ${editing.name}` : "Invite someone"}><StaffForm person={editing} meta={meta} onDone={() => setEditing(null)} /></Dialog>
          </>
        )}
      </Ready>
      <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
    </Page>
  );
}
