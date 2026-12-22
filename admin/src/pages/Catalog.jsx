import { ArrowLeft, ArrowRight, ImagePlus, Star, Trash2, X } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Check, Confirm, Dialog, Field, Filters, formatDate, formatTime, Lead, mark, Page, Pages, Panel, Picture, Ready, SaveBar, Status, Table, Tabs, Thumb } from "../components/ui.jsx";
import { useAction, useCan, useFilters, useForm, useMoney } from "../hooks.js";
import { useReadQuery } from "../services/api.js";
import { Options, optionsBody, optionValues } from "../components/Options.jsx";

const useCategories = () => useReadQuery({ url: "/admin/categories" }).data?.categories || [];
const productStatus = (p) => (p.isArchived ? "archived" : p.isActive ? "published" : "draft");

/** The number, and a bar that turns red when it's time to order more. Full means four times the warning level. */
function Stock({ p }) {
  const isLow = p.stock <= p.lowStockThreshold;
  return (
    <span className="inline-block w-24 text-right">
      <span className={isLow ? "font-medium text-bad" : ""}>{p.stock || "Sold out"}</span>
      <span aria-hidden="true" className="mt-1 block h-1 bg-sand"><span className={`block h-full ${isLow ? "bg-bad" : "bg-forest"}`} style={{ width: `${Math.min(100, (p.stock / Math.max(1, p.lowStockThreshold * 4)) * 100)}%` }} /></span>
    </span>
  );
}

const Actions = ({ children }) => <span className="inline-flex flex-wrap gap-4">{children}</span>;

// --- Products ---

export function Products() {
  const can = useCan();
  const money = useMoney();
  const [filters, set] = useFilters();
  const categories = useCategories();
  const query = useReadQuery({ url: "/admin/products", ...filters });
  return (
    <Page title="Products" actions={can("products.create") && <Link to="/products/new" className="btn btn-primary">Add product</Link>}>
      <Filters filters={filters} set={set} search="Search by name or SKU"
        tabs={{ name: "status", label: "Status", options: [["published", "Published"], ["draft", "Hidden"], ["archived", "Archived"]] }}
        selects={[
          { name: "category", label: "Category", options: categories.map((c) => [c._id, c.name]) },
          { name: "stock", label: "Stock", options: [["low", "Low"], ["out", "Sold out"]] },
        ]} />
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Products" rows={data.products} empty="No products match. Try another word or clear the filters." to={(p) => `/products/${p._id}`} columns={[
              { head: "Product", cell: (p) => <Lead to={`/products/${p._id}`} title={p.name} media={<Thumb product={p} />}>{p.sku}</Lead> },
              { head: "Category", cell: (p) => p.category?.name },
              { head: "Status", cell: (p) => <Status status={productStatus(p)} /> },
              { head: "Stock", right: true, cell: (p) => <Stock p={p} /> },
              { head: "Price", right: true, cell: (p) => <>{money(p.price)}{p.compareAtPrice > p.price && <s className="block text-sm text-ink-soft">{money(p.compareAtPrice)}</s>}</> },
            ]} />
            <Pages data={data} one="product" many="products" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}

/** Big photos, such as those from a phone, are made smaller in the browser so they fit in one request. */
async function shrink(file) {
  if (file.size <= 3.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob ? new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" }) : file;
  } catch {
    return file; // the server explains what's wrong with it
  }
}

function Images({ images, onChange }) {
  const [run] = useAction();
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [isOver, setOver] = useState(false);
  // One picture per request: the hosting accepts about 4.5 MB per request.
  const upload = async (files) => {
    if (!files.length) return;
    setBusy(true);
    const added = [];
    try {
      for (const file of files) {
        const body = new FormData();
        body.append("images", await shrink(file));
        const result = await run({ url: "/admin/products/images", body });
        if (!result) break;
        added.push(...result.images);
      }
    } finally {
      setBusy(false);
      if (added.length) onChange([...images, ...added]);
    }
  };
  const move = (i, by) => {
    const next = [...images];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const addAddress = () => {
    if (!/^https:\/\/\S+$/.test(url)) return toast.error("Image addresses must start with https://.");
    if (!images.some((i) => i.url === url)) onChange([...images, { url, alt: "" }]);
    setUrl("");
  };
  return (
    <>
      <p className="mb-5 max-w-prose text-ink-soft">The first one is shown in lists. Describe each picture for people who can&apos;t see it.</p>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]">
        {images.map((image, i) => (
          <li key={image.url} className="flex flex-col rounded-ui border border-line bg-ivory">
            <div className="relative">
              <Picture url={image.url} className="w-full" />
              {i === 0 && <span className="absolute left-2 top-2 rounded-ui bg-ink px-2 py-0.5 text-sm text-white">Main</span>}
            </div>
            <div className="p-2">
              <input className="input text-sm" aria-label={`Description of image ${i + 1}`} placeholder="Description" value={image.alt || ""} maxLength={160} onChange={(e) => onChange(images.map((im, n) => (n === i ? { ...im, alt: e.target.value } : im)))} />
              <div className="mt-1 flex">
                <button type="button" className="icon-btn" disabled={!i} onClick={() => move(i, -1)} aria-label={`Move image ${i + 1} earlier`} title="Earlier"><ArrowLeft size={17} strokeWidth={1.75} aria-hidden="true" /></button>
                <button type="button" className="icon-btn" disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label={`Move image ${i + 1} later`} title="Later"><ArrowRight size={17} strokeWidth={1.75} aria-hidden="true" /></button>
                <button type="button" className="icon-btn ml-auto hover:text-bad" onClick={() => onChange(images.filter((_, n) => n !== i))} aria-label={`Remove image ${i + 1}`} title="Remove"><Trash2 size={17} strokeWidth={1.75} aria-hidden="true" /></button>
              </div>
            </div>
          </li>
        ))}
        <li>
          <label
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) upload([...e.dataTransfer.files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type))); }}
            className={`flex h-full min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-ui border border-dashed p-4 text-center transition-colors focus-within:outline-2 focus-within:outline-forest ${isOver ? "border-forest bg-tint-forest" : "border-ink/35 hover:border-ink hover:bg-ivory"} ${busy ? "opacity-50" : ""}`}
          >
            <ImagePlus size={24} strokeWidth={1.5} aria-hidden="true" />
            <span className="font-medium">{busy ? "Uploading…" : "Add pictures"}<span className="block text-sm font-normal text-ink-soft">JPEG, PNG or WebP. Big photos are made smaller for you.</span></span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => { const files = [...e.target.files]; e.target.value = ""; upload(files); }} />
          </label>
        </li>
      </ul>
      <div className="mt-5 flex max-w-xl gap-2.5">
        <input className="input" type="url" aria-label="Web address of a picture" placeholder="Or paste a picture's web address" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAddress(); } }} />
        <Button variant="plain" onClick={addAddress}>Add</Button>
      </div>
    </>
  );
}

export function ProductForm() {
  const { id } = useParams();
  const query = useReadQuery({ url: `/admin/products/${id}` }, { skip: !id });
  if (!id) return <Editor key="new" />;
  return <Ready query={query}>{({ product }) => <Editor key={product._id} product={product} />}</Ready>;
}

/** What customers will see in the list, while it is being typed. */
function Preview({ values, category }) {
  const money = useMoney();
  const price = money.toMinor(values.price);
  const before = money.toMinor(values.compareAtPrice);
  return (
    <Panel title="Preview">
      <Picture url={values.images[0]?.url} className="mx-auto w-full max-w-56" />
      <div className="mx-auto mt-3 max-w-56">
        <p className="font-display text-lg leading-snug wrap-anywhere">{values.name || <span className="text-ink-soft">Name</span>}</p>
        <p className="mt-0.5">{price > 0 ? money(price) : <span className="text-ink-soft">Price</span>}{price > 0 && before > price && <s className="ml-2 text-ink-soft">{money(before)}</s>}</p>
        {category && <p className="mt-0.5 text-sm text-ink-soft">{category}</p>}
      </div>
    </Panel>
  );
}

function Editor({ product }) {
  const money = useMoney();
  const can = useCan();
  const navigate = useNavigate();
  const categories = useCategories();
  const [run, busy] = useAction();
  const [ask, setAsk] = useState(null);
  const readOnly = !can(product ? "products.update" : "products.create") || product?.isArchived;
  const form = useForm(
    product
      ? { ...product, price: money.toText(product.price), compareAtPrice: money.toText(product.compareAtPrice), specs: (product.specs || []).map((s) => `${s.label}: ${s.value}`).join("\n"), ...optionValues(product, money) }
      : { name: "", slug: "", description: "", specs: "", price: "", compareAtPrice: "", sku: "", category: "", images: [], stock: "0", lowStockThreshold: "5", isFeatured: false, isActive: true, options: [], variantData: {} }
  );

  const submit = async (e) => {
    e.preventDefault();
    const v = form.values;
    const price = money.toMinor(v.price);
    const compareAtPrice = money.toMinor(v.compareAtPrice);
    const errors = {};
    if (price === null || Number.isNaN(price)) errors.price = "Enter a price, for example 19.99.";
    if (Number.isNaN(compareAtPrice)) errors.compareAtPrice = "Enter a price, or leave this empty.";
    if (!v.category) errors.category = "Choose a category.";
    const lines = v.specs.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.some((line) => !/^[^:]+:\s*\S/.test(line))) errors.specs = "Write each line as a name, a colon and a value, for example Height: 48 cm.";
    if (Object.keys(errors).length) return form.showErrors(errors);
    const choices = optionsBody(v, money, !product);
    if (choices.error) return toast.error(choices.error);
    const body = {
      name: v.name, description: v.description, specs: lines.map((line) => ({ label: line.slice(0, line.indexOf(":")).trim(), value: line.slice(line.indexOf(":") + 1).trim() })), sku: v.sku, category: v.category, price, compareAtPrice,
      images: v.images.map(({ url, publicId, alt }) => ({ url, publicId, alt })),
      lowStockThreshold: Number(v.lowStockThreshold), isFeatured: v.isFeatured, isActive: v.isActive,
      ...(v.slug ? { slug: v.slug } : {}), ...(product || choices.variants.length ? {} : { stock: Number(v.stock) }),
      options: choices.options, variants: choices.variants,
    };
    const result = await run(
      product ? { url: `/admin/products/${product._id}`, method: "PATCH", body } : { url: "/admin/products", body },
      product ? "Product saved." : "Product added.",
      form.fail
    );
    if (!result) return;
    const next = { ...v, ...optionValues(result.product, money) }; // new combinations now have their IDs
    form.setValues(next);
    form.saved(next);
    if (!product) navigate(`/products/${result.product._id}`, { replace: true });
  };
  const archive = async () => {
    if (await run({ url: `/admin/products/${product._id}`, method: "DELETE" }, "Product archived.")) navigate("/products");
    setAsk(null);
  };

  return (
    <Page back={["/products", "All products"]} title={product ? product.name : "Add product"} status={product && <Status status={productStatus(product)} />} actions={product && can("products.delete") && (
      product.isArchived
        ? <Button busy={busy} onClick={() => run({ url: `/admin/products/${product._id}/restore` }, "Product restored. It stays hidden until you publish it.")}>Restore</Button>
        : <Button variant="plain" onClick={() => setAsk({ title: `Archive ${product.name}?`, text: "It disappears from the store at once. Past orders keep it, and you can restore it later.", action: "Archive product", onYes: archive })}>Archive</Button>
    )}>
      {product?.isArchived && <p className="mb-5 rounded-ui bg-tint-ochre p-4">This product is archived. Restore it to make changes.</p>}
      <form noValidate onSubmit={submit}>
        <fieldset disabled={readOnly} className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
          <div className="grid gap-5">
            <Panel title="What it is">
              <div className="grid gap-5">
                <Field label="Name" {...form.field("name")} maxLength={120} />
                <Field label="Description" as="textarea" rows={6} {...form.field("description")} maxLength={5000} />
              </div>
            </Panel>
            <Panel title="Pictures"><Images images={form.values.images} onChange={(images) => form.set("images", images)} /></Panel>
            <Panel title="Options"><Options form={form} product={product} /></Panel>
            <Panel title="Details">
              <div className="grid gap-5">
                <Field label="Specifications" optional as="textarea" rows={5} hint="One per line, for example Height: 48 cm. Customers also see these when they compare products." {...form.field("specs")} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="SKU" hint="Your own unique code." {...form.field("sku")} maxLength={40} />
                  <Field label="Web address" optional hint="Made from the name if left empty." {...form.field("slug")} maxLength={80} />
                </div>
              </div>
            </Panel>
          </div>
          <div className="grid gap-5">
            <Panel title="In the store">
              <Check label="Published" hint="Visible in the store" {...form.check("isActive")} />
              <Check label="Featured" hint="Shown first in the home page's picks" {...form.check("isFeatured")} />
              <Field label="Category" className="mt-3" as="select" {...form.field("category")}>
                <option value="">Choose a category</option>
                {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </Field>
            </Panel>
            <Panel title="Price">
              <div className="grid gap-5">
                <Field label={`Price (${money.currency})`} inputMode="decimal" {...form.field("price")} />
                <Field label={`Price before reduction (${money.currency})`} optional inputMode="decimal" hint="Shown crossed out." {...form.field("compareAtPrice")} />
              </div>
            </Panel>
            <Panel title="Stock">
              <div className="grid gap-5">
                {product ? (
                  <p className="flex items-baseline justify-between gap-4"><span><span className="font-display text-3xl">{product.stock}</span> <span className="text-ink-soft">in stock</span></span>{can("inventory.adjust") && <Link className="link" to={`/inventory?q=${encodeURIComponent(product.sku)}`}>Change stock</Link>}</p>
                ) : form.values.options.length ? <p className="text-ink-soft">Set the starting stock of each combination under Options.</p> : <Field label="Starting stock" type="number" min="0" {...form.field("stock")} />}
                <Field label="Warn me at" type="number" min="0" hint="Units left when it counts as low." {...form.field("lowStockThreshold")} />
              </div>
            </Panel>
            <Preview values={form.values} category={categories.find((c) => c._id === form.values.category)?.name} />
          </div>
        </fieldset>
        {!readOnly && <SaveBar form={form} busy={busy} always={!product} action={product ? "Save product" : "Add product"} />}
      </form>
      <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
    </Page>
  );
}

// --- Categories ---

const COLORS = [["rose", "Clay"], ["glass", "Sage"], ["marigold", "Ochre"], ["sky", "Mist"], ["lilac", "Stone"]];

function CategoryForm({ category, all, onDone }) {
  const [run, busy] = useAction();
  const form = useForm({ name: "", description: "", color: "glass", parent: "", sortOrder: "0", isActive: true, ...category, ...(category._id && { parent: category.parent || "" }) });
  const submit = async (e) => {
    e.preventDefault();
    const { name, description, color, parent, sortOrder, isActive } = form.values;
    const body = { name, description, color, parent: parent || null, sortOrder: Number(sortOrder), isActive };
    if (await run({ url: `/admin/categories${category._id ? `/${category._id}` : ""}`, method: category._id ? "PATCH" : "POST", body }, "Category saved.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <Field label="Name" {...form.field("name")} maxLength={60} />
      <Field label="Description" optional {...form.field("description")} maxLength={300} />
      <fieldset>
        <legend className="mb-2 font-medium">Colour marker</legend>
        <div className="flex gap-2.5">
          {COLORS.map(([v, name]) => (
            <label key={v} title={name} className={`size-10 cursor-pointer rounded-full border-3 border-white outline-2 transition-[outline-color] has-focus-visible:outline-dashed ${mark(v)} ${form.values.color === v ? "outline-ink" : "outline-transparent hover:outline-ink/30"}`}>
              <input type="radio" name="color" value={v} checked={form.values.color === v} onChange={() => form.set("color", v)} className="sr-only" /><span className="sr-only">{name}</span>
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-sm text-ink-soft">Helps you recognise it here. Customers don&apos;t see it.</p>
      </fieldset>
      <Field label="Inside" as="select" {...form.field("parent")}>
        <option value="">No parent, top level</option>
        {all.filter((c) => !c.parent && c._id !== category._id).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
      </Field>
      <Field label="Position" type="number" min="0" hint="Lower numbers come first." {...form.field("sortOrder")} />
      <Check label="Visible in the store" {...form.check("isActive")} />
      <Button type="submit" busy={busy}>Save category</Button>
    </form>
  );
}

export function Categories() {
  const query = useReadQuery({ url: "/admin/categories" });
  const [editing, setEditing] = useState(null);
  const [ask, setAsk] = useState(null);
  const [run, busy] = useAction();
  const remove = (c) => setAsk({
    title: `Delete ${c.name}?`, text: "This can't be undone.", action: "Delete category",
    onYes: async () => { await run({ url: `/admin/categories/${c._id}`, method: "DELETE" }, "Category deleted."); setAsk(null); },
  });
  return (
    <Page title="Categories" actions={<Button onClick={() => setEditing({})}>Add category</Button>}>
      <Ready query={query}>
        {({ categories }) => (
          <>
            <Table caption="Categories" rows={categories} empty="Add a category to group your products." columns={[
              { head: "Name", cell: (c) => <Lead title={c.name} media={<span aria-hidden="true" className={`size-8 shrink-0 rounded-full ${mark(c.color)}`} />}>{c.parent && `Inside ${categories.find((p) => p._id === c.parent)?.name || "another category"}`}</Lead> },
              { head: "Status", cell: (c) => <Status status={c.isActive ? "published" : "draft"} /> },
              { head: "Products", right: true, cell: (c) => <Link className="link" to={`/products?category=${c._id}`}>{c.productCount}<span className="sr-only"> products in {c.name}</span></Link> },
              { head: "Actions", hideHead: true, right: true, cell: (c) => <Actions><button type="button" className="link" onClick={() => setEditing(c)}>Edit<span className="sr-only"> {c.name}</span></button><button type="button" className="link" onClick={() => remove(c)}>Delete<span className="sr-only"> {c.name}</span></button></Actions> },
            ]} />
            <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? "Edit category" : "Add category"}>
              <CategoryForm category={editing} all={categories} onDone={() => setEditing(null)} />
            </Dialog>
          </>
        )}
      </Ready>
      <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
    </Page>
  );
}

// --- Inventory ---

const MOVES = { initial: "Starting stock", restock: "Delivery received", correction: "Count corrected", damage: "Damaged or lost", sale: "Sold", cancellation: "Order cancelled", return: "Returned" };

function StockForm({ product, onDone }) {
  const [run, busy] = useAction();
  const variants = product.variants || [];
  const form = useForm({ type: "restock", amount: "", note: "", variant: variants.length === 1 ? variants[0]._id : "" });
  const { type, amount, note, variant } = form.values;
  const chosen = variants.find((v) => v._id === variant);
  const now = variants.length ? chosen?.stock ?? 0 : product.stock;
  const units = Number(amount);
  const change = type === "damage" ? -Math.abs(units) : units;
  const valid = amount !== "" && Number.isInteger(units) && units !== 0;
  const submit = async (e) => {
    e.preventDefault();
    if (variants.length && !chosen) return form.showErrors({ variant: "Choose which option the change is for." });
    if (!valid) return form.showErrors({ amount: "Enter a whole number." });
    const onError = (error) => (error?.data?.details?.[0]?.field === "change" ? form.showErrors({ amount: error.data.message }) : form.fail(error));
    if (await run({ url: `/admin/inventory/${product._id}/adjust`, body: { change, type, note, ...(chosen && { variant: chosen._id }) } }, "Stock updated.", onError)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <div className="flex items-center gap-4 rounded-ui bg-ivory p-4">
        <Thumb product={product} className="w-14" />
        <p aria-live="polite"><span className="block text-ink-soft">{valid ? "Stock changes to" : "In stock now"}</span><span className="font-display text-3xl leading-tight">{valid && <><span className="text-ink-soft">{now}</span> <ArrowRight size={20} strokeWidth={1.5} className="inline text-ink-soft" aria-label="to" /> </>}{valid ? now + change : now}</span></p>
      </div>
      {variants.length > 0 && (
        <Field label="Option" as="select" {...form.field("variant")}>
          <option value="">Choose an option</option>
          {variants.map((v) => <option key={v._id} value={v._id}>{v.values.join(" / ")} ({v.stock} in stock)</option>)}
        </Field>
      )}
      <Field label="What happened?" as="select" {...form.field("type")}>{["restock", "correction", "damage"].map((v) => <option key={v} value={v}>{MOVES[v]}</option>)}</Field>
      <Field label={type === "correction" ? "Difference" : "Units"} type="number" data-first hint={type === "correction" ? "Use a minus sign if you counted fewer." : undefined} {...form.field("amount")} />
      <Field label="Note" optional {...form.field("note")} maxLength={300} />
      <Button type="submit" busy={busy}>Update stock</Button>
    </form>
  );
}

export function Inventory() {
  const can = useCan();
  const [filters, set] = useFilters();
  const { history, ...rest } = filters;
  const products = useReadQuery({ url: "/admin/products", limit: 25, ...rest }, { skip: !can("products.read") || Boolean(history) });
  const movements = useReadQuery({ url: "/admin/inventory/movements", page: filters.page, limit: 25 }, { skip: !history });
  const [editing, setEditing] = useState(null);
  const view = history ? "history" : filters.stock || "";
  return (
    <Page title="Inventory">
      <div className="mb-5"><Tabs label="View" options={[["", "All stock"], ["low", "Low"], ["out", "Sold out"], ["history", "History"]]} value={view} onChange={(v) => set(v === "history" ? { history: "1", stock: "", q: "" } : { history: "", stock: v })} /></div>
      {history ? (
        <Ready query={movements}>
          {(data) => (
            <>
              <Table caption="Stock history" rows={data.movements} columns={[
                { head: "Product", cell: (m) => <Lead title={m.variantLabel ? `${m.product?.name} (${m.variantLabel})` : m.product?.name}>{formatTime(m.createdAt)}</Lead> },
                { head: "What happened", cell: (m) => <>{MOVES[m.type]}{m.order && can("orders.read") && <> in <Link className="link" to={`/orders/${m.order._id}`}>{m.order.orderNumber}</Link></>}{m.note && <span className="block text-sm text-ink-soft">{m.note}</span>}</> },
                { head: "By", cell: (m) => m.by?.name || "Automatic" },
                { head: "Change", right: true, cell: (m) => <span className={`font-medium ${m.change > 0 ? "text-forest" : "text-clay-dark"}`}>{m.change > 0 ? `+${m.change}` : `−${Math.abs(m.change)}`}</span> },
                { head: "Stock after", right: true, cell: (m) => m.stockAfter },
              ]} />
              <Pages data={data} one="change" many="changes" onPage={(page) => set({ page })} />
            </>
          )}
        </Ready>
      ) : (
        <>
          <Filters filters={filters} set={set} search="Search by name or SKU" />
          <Ready query={products}>
            {(data) => (
              <>
                <Table caption="Stock levels" rows={data.products} empty={view ? "No products here. That's good news." : "No products match."} columns={[
                  { head: "Product", cell: (p) => <Lead to={`/products/${p._id}`} title={p.name} media={<Thumb product={p} />}>{p.sku}{p.variants?.length > 0 && <span className="block">{p.variants.map((v) => `${v.values.join(" / ")}: ${v.stock}`).join(", ")}</span>}</Lead> },
                  { head: "Sold", right: true, cell: (p) => p.soldCount },
                  { head: "Warn at", right: true, minor: true, cell: (p) => p.lowStockThreshold },
                  { head: "Stock", right: true, cell: (p) => <Stock p={p} /> },
                  { head: "Actions", hideHead: true, right: true, cell: (p) => can("inventory.adjust") && <button type="button" className="link" onClick={() => setEditing(p)}>Change stock<span className="sr-only"> of {p.name}</span></button> },
                ]} />
                <Pages data={data} one="product" many="products" onPage={(page) => set({ page })} />
              </>
            )}
          </Ready>
        </>
      )}
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.name}>
        <StockForm product={editing} onDone={() => setEditing(null)} />
      </Dialog>
    </Page>
  );
}

// --- Coupons ---

const dateText = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const whole = (text) => (text === "" || text === null ? null : Number(text));

function CouponForm({ coupon, onDone }) {
  const money = useMoney();
  const [run, busy] = useAction();
  const fixed = coupon.type === "fixed";
  const form = useForm({
    code: coupon.code || "", type: coupon.type || "percent", value: coupon._id ? (fixed ? money.toText(coupon.value) : String(coupon.value)) : "",
    minSubtotal: money.toText(coupon.minSubtotal || null), maxDiscount: money.toText(coupon.maxDiscount), usageLimit: coupon.usageLimit ?? "",
    perCustomerLimit: coupon._id ? (coupon.perCustomerLimit ?? "") : "1", startsAt: dateText(coupon.startsAt), expiresAt: dateText(coupon.expiresAt), isActive: coupon.isActive ?? true,
  });
  const v = form.values;
  const submit = async (e) => {
    e.preventDefault();
    const value = v.type === "fixed" ? money.toMinor(v.value) : whole(v.value);
    const minSubtotal = money.toMinor(v.minSubtotal) ?? 0;
    const maxDiscount = money.toMinor(v.maxDiscount);
    const errors = {};
    if (!value) errors.value = v.type === "fixed" ? "Enter an amount." : "Enter a whole number from 1 to 100.";
    if (Number.isNaN(minSubtotal)) errors.minSubtotal = "Enter an amount, or leave this empty.";
    if (Number.isNaN(maxDiscount)) errors.maxDiscount = "Enter an amount, or leave this empty.";
    if (Object.keys(errors).length) return form.showErrors(errors);
    const body = {
      ...(coupon._id ? {} : { code: v.code }), type: v.type, value, minSubtotal, maxDiscount, usageLimit: whole(v.usageLimit), perCustomerLimit: whole(v.perCustomerLimit),
      startsAt: v.startsAt ? `${v.startsAt}T00:00:00.000Z` : null, expiresAt: v.expiresAt ? `${v.expiresAt}T23:59:59.000Z` : null, isActive: v.isActive,
    };
    if (await run({ url: `/admin/coupons${coupon._id ? `/${coupon._id}` : ""}`, method: coupon._id ? "PATCH" : "POST", body }, "Coupon saved.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid items-start gap-5 sm:grid-cols-2">
      <Field label="Code" className="sm:col-span-2" readOnly={Boolean(coupon._id)} {...form.field("code")} maxLength={30} />
      <Field label="Type" as="select" {...form.field("type")}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></Field>
      <Field label={v.type === "fixed" ? `Amount (${money.currency})` : "Percent off"} inputMode="decimal" {...form.field("value")} />
      <Field label={`Minimum order (${money.currency})`} hint="Can be left empty, like all below." inputMode="decimal" {...form.field("minSubtotal")} />
      <Field label={`Largest discount (${money.currency})`} inputMode="decimal" {...form.field("maxDiscount")} />
      <Field label="Total uses" type="number" min="1" {...form.field("usageLimit")} />
      <Field label="Uses per customer" type="number" min="1" {...form.field("perCustomerLimit")} />
      <Field label="First day" type="date" {...form.field("startsAt")} />
      <Field label="Last day" type="date" {...form.field("expiresAt")} />
      <div className="sm:col-span-2"><Check label="Customers can use it" {...form.check("isActive")} /></div>
      <Button type="submit" busy={busy} className="sm:col-span-2">Save coupon</Button>
    </form>
  );
}

const couponStatus = (c) => (!c.isActive ? "disabled" : c.expiresAt && new Date(c.expiresAt) < new Date() ? "expired" : c.startsAt && new Date(c.startsAt) > new Date() ? "scheduled" : "active");

export function Coupons() {
  const can = useCan();
  const money = useMoney();
  const query = useReadQuery({ url: "/admin/coupons" });
  const [editing, setEditing] = useState(null);
  const [ask, setAsk] = useState(null);
  const [run, busy] = useAction();
  const manage = can("coupons.manage");
  const remove = (c) => setAsk({
    title: `Delete ${c.code}?`, text: "Past orders keep their discount. This can't be undone.", action: "Delete coupon",
    onYes: async () => { await run({ url: `/admin/coupons/${c._id}`, method: "DELETE" }, "Coupon deleted."); setAsk(null); },
  });
  return (
    <Page title="Coupons" actions={manage && <Button onClick={() => setEditing({})}>Add coupon</Button>}>
      <Ready query={query}>
        {({ coupons }) => (
          <Table caption="Coupons" rows={coupons} empty="No coupons yet. Add one to offer a discount at checkout." columns={[
            { head: "Code", cell: (c) => <span className="inline-block rounded-ui border border-dashed border-ink/40 bg-ivory px-2.5 py-1 font-medium tracking-wide">{c.code}</span> },
            { head: "Discount", cell: (c) => <Lead title={c.type === "percent" ? `${c.value}% off` : `${money(c.value)} off`}>{c.minSubtotal > 0 && `Orders from ${money(c.minSubtotal)}`}</Lead> },
            { head: "Status", cell: (c) => <Status status={couponStatus(c)} /> },
            { head: "Last day", cell: (c) => (c.expiresAt ? formatDate(c.expiresAt) : "No end") },
            { head: "Used", right: true, cell: (c) => `${c.usedCount}${c.usageLimit ? ` of ${c.usageLimit}` : ""}` },
            { head: "Actions", hideHead: true, right: true, cell: (c) => manage && <Actions><button type="button" className="link" onClick={() => setEditing(c)}>Edit<span className="sr-only"> {c.code}</span></button><button type="button" className="link" onClick={() => remove(c)}>Delete<span className="sr-only"> {c.code}</span></button></Actions> },
          ]} />
        )}
      </Ready>
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? `Edit ${editing.code}` : "Add coupon"}><CouponForm coupon={editing} onDone={() => setEditing(null)} /></Dialog>
      <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
    </Page>
  );
}

// --- Timed sales ---

/** A date and time in the browser's own time zone, as a datetime-local field wants it. */
const localText = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const saleStatus = (s, now = new Date()) => (!s.isActive ? "disabled" : new Date(s.endsAt) <= now ? "expired" : new Date(s.startsAt) > now ? "scheduled" : "active");
const SCOPES = [["all", "Everything in the store"], ["categories", "Some categories"], ["products", "Some products"]];

/** Search for products and collect the ones a sale covers. */
function ProductPicker({ chosen, onChange, error }) {
  const [q, setQ] = useState("");
  const term = q.trim();
  const skip = term.length < 2;
  const { currentData, isFetching } = useReadQuery({ url: "/admin/products", q: term, limit: 8 }, { skip });
  const has = (p) => chosen.some((c) => c._id === p._id);
  return (
    <div className="grid gap-3">
      <Field label="Find products" hint="Type at least 2 letters of a name or SKU." value={q} onChange={(e) => setQ(e.target.value)} error={error} autoComplete="off" />
      {!skip && (
        <ul aria-label="Matching products" aria-busy={isFetching || undefined} className="divide-y divide-line rounded-ui border border-line bg-white">
          {currentData?.products.length === 0 && <li className="px-4 py-3 text-ink-soft">No product matches “{term}”.</li>}
          {currentData?.products.map((p) => (
            <li key={p._id} className="flex items-center gap-3 px-4 py-2">
              <Thumb product={p} className="w-8" />
              <span className="min-w-0 grow truncate">{p.name}</span>
              <button type="button" className="link min-h-9" disabled={has(p)} onClick={() => onChange([...chosen, { _id: p._id, name: p.name }])}>{has(p) ? "Added" : "Add"}<span className="sr-only"> {p.name}</span></button>
            </li>
          ))}
        </ul>
      )}
      {chosen.length > 0 && (
        <ul aria-label="Products in this sale" className="flex flex-wrap gap-2">
          {chosen.map((p) => (
            <li key={p._id} className="inline-flex items-center gap-1 rounded-ui border border-line bg-ivory py-1 pl-3 pr-1">
              {p.name}
              <button type="button" className="grid size-8 place-items-center rounded-ui hover:bg-ink/8" onClick={() => onChange(chosen.filter((c) => c._id !== p._id))}><X size={15} aria-hidden="true" /><span className="sr-only">Remove {p.name}</span></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SaleForm({ sale, onDone }) {
  const [run, busy] = useAction();
  const { data: categoryData } = useReadQuery({ url: "/admin/categories" });
  const form = useForm({
    name: sale.name || "", percentOff: sale.percentOff ? String(sale.percentOff) : "", startsAt: localText(sale.startsAt), endsAt: localText(sale.endsAt),
    appliesTo: sale.appliesTo || "all", isActive: sale.isActive ?? true,
  });
  const [categories, setCategories] = useState(() => (sale.categories || []).map((c) => c._id));
  const [products, setProducts] = useState(() => (sale.products || []).map(({ _id, name }) => ({ _id, name })));
  const v = form.values;
  const submit = async (e) => {
    e.preventDefault();
    const percentOff = Number(v.percentOff);
    const errors = {};
    if (!v.name.trim()) errors.name = "Give the sale a name, such as Winter sale.";
    if (!(Number.isInteger(percentOff) && percentOff >= 1 && percentOff <= 90)) errors.percentOff = "Enter a whole number from 1 to 90.";
    if (!v.startsAt) errors.startsAt = "Choose when the sale starts.";
    if (!v.endsAt) errors.endsAt = "Choose when the sale ends.";
    else if (v.startsAt && new Date(v.endsAt) <= new Date(v.startsAt)) errors.endsAt = "The end must be after the start.";
    if (v.appliesTo === "categories" && !categories.length) errors.categories = "Choose at least one category.";
    if (v.appliesTo === "products" && !products.length) errors.products = "Add at least one product.";
    if (Object.keys(errors).length) return form.showErrors(errors);
    const body = {
      name: v.name.trim(), percentOff, startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(), appliesTo: v.appliesTo,
      categories: v.appliesTo === "categories" ? categories : [], products: v.appliesTo === "products" ? products.map((p) => p._id) : [], isActive: v.isActive,
    };
    if (await run({ url: `/admin/timed-sales${sale._id ? `/${sale._id}` : ""}`, method: sale._id ? "PATCH" : "POST", body }, "Sale saved.", form.fail)) onDone();
  };
  return (
    <form noValidate onSubmit={submit} className="grid items-start gap-5 sm:grid-cols-2">
      <Field label="Name" hint="Shown to customers next to the price." {...form.field("name")} maxLength={60} />
      <Field label="Percent off" inputMode="numeric" hint="From 1 to 90." {...form.field("percentOff")} />
      <Field label="Starts" type="datetime-local" {...form.field("startsAt")} />
      <Field label="Ends" type="datetime-local" {...form.field("endsAt")} />
      <fieldset className="grid gap-1 sm:col-span-2">
        <legend className="mb-1 font-medium">Products in the sale</legend>
        {SCOPES.map(([value, text]) => (
          <label key={value} className="flex min-h-10 cursor-pointer items-center gap-3">
            <input type="radio" name="appliesTo" value={value} checked={v.appliesTo === value} onChange={() => form.set("appliesTo", value)} className="size-4.5 accent-forest" />{text}
          </label>
        ))}
      </fieldset>
      {v.appliesTo === "categories" && (
        <fieldset className="sm:col-span-2" aria-describedby={form.errors.categories ? "sale-categories-error" : undefined}>
          <legend className="mb-1 font-medium">Categories</legend>
          <p className="mb-2 text-sm text-ink-soft">A category includes its sub-categories.</p>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {(categoryData?.categories || []).map((c) => (
              <Check key={c._id} label={c.name} checked={categories.includes(c._id)} onChange={(e) => { form.setErrors((x) => ({ ...x, categories: undefined })); setCategories(e.target.checked ? [...categories, c._id] : categories.filter((id) => id !== c._id)); }} />
            ))}
          </div>
          {form.errors.categories && <p id="sale-categories-error" role="alert" className="mt-1 text-sm font-medium text-bad">{form.errors.categories}</p>}
        </fieldset>
      )}
      {v.appliesTo === "products" && (
        <div className="sm:col-span-2"><ProductPicker chosen={products} onChange={(next) => { form.setErrors((x) => ({ ...x, products: undefined })); setProducts(next); }} error={form.errors.products} /></div>
      )}
      <div className="sm:col-span-2"><Check label="Switched on" hint="Turn it off to stop the sale early without deleting it." {...form.check("isActive")} /></div>
      <p className="text-sm text-ink-soft sm:col-span-2">If two sales cover the same product, the bigger cut applies. They never add up. Coupons still work on top.</p>
      <Button type="submit" busy={busy} className="sm:col-span-2">Save sale</Button>
    </form>
  );
}

export function TimedSales() {
  const can = useCan();
  const query = useReadQuery({ url: "/admin/timed-sales" });
  const [editing, setEditing] = useState(null);
  const [ask, setAsk] = useState(null);
  const [run, busy] = useAction();
  const manage = can("coupons.manage");
  const remove = (s) => setAsk({
    title: `Delete ${s.name}?`, text: "Prices go back to normal at once. Orders already placed keep the price they were placed at.", action: "Delete sale",
    onYes: async () => { await run({ url: `/admin/timed-sales/${s._id}`, method: "DELETE" }, "Sale deleted."); setAsk(null); },
  });
  const covers = (s) => (s.appliesTo === "all" ? "Everything" : s.appliesTo === "categories" ? s.categories.map((c) => c?.name).filter(Boolean).join(", ") : `${s.products.length} product${s.products.length === 1 ? "" : "s"}`);
  return (
    <Page title="Timed sales" intro="A percentage off that starts and ends by itself. Customers see the reduced price and the price before it." actions={manage && <Button onClick={() => setEditing({})}>Add sale</Button>}>
      <Ready query={query}>
        {({ sales }) => (
          <Table caption="Timed sales" rows={sales} empty="No sales yet. Add one to take a percentage off for a set time." columns={[
            { head: "Sale", cell: (s) => <Lead title={`${s.percentOff}% off`}>{s.name}</Lead> },
            { head: "Covers", cell: (s) => covers(s) },
            { head: "Status", cell: (s) => <Status status={saleStatus(s)} /> },
            { head: "When", cell: (s) => <span className="whitespace-nowrap">{formatTime(s.startsAt)}<span className="block text-ink-soft">to {formatTime(s.endsAt)}</span></span> },
            { head: "Actions", hideHead: true, right: true, cell: (s) => manage && <Actions><button type="button" className="link" onClick={() => setEditing(s)}>Edit<span className="sr-only"> {s.name}</span></button><button type="button" className="link" onClick={() => remove(s)}>Delete<span className="sr-only"> {s.name}</span></button></Actions> },
          ]} />
        )}
      </Ready>
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?._id ? `Edit ${editing.name}` : "Add sale"}>{editing && <SaleForm sale={editing} onDone={() => setEditing(null)} />}</Dialog>
      <Confirm ask={ask} onClose={() => setAsk(null)} busy={busy} />
    </Page>
  );
}

// --- Reviews ---

const Rating = ({ value }) => (
  <span role="img" aria-label={`${value} of 5`} className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={15} strokeWidth={1.5} aria-hidden="true" className={n <= value ? "fill-clay text-clay" : "text-ink/30"} />)}</span>
);

export function Reviews() {
  const [filters, set] = useFilters();
  const query = useReadQuery({ url: "/admin/reviews", ...filters });
  const [run, busy] = useAction();
  return (
    <Page title="Reviews" intro="Hidden reviews don't appear in the store and don't count towards the rating.">
      <Ready query={query}>
        {(data) => (
          <>
            <Table caption="Reviews" rows={data.reviews} empty="When customers review a product they received, it appears here." columns={[
              { head: "Product", cell: (r) => <Lead title={r.product?.name}>{r.authorName}, {formatDate(r.createdAt)}</Lead> },
              { head: "Review", wide: true, cell: (r) => <><Rating value={r.rating} /><p className="whitespace-pre-line">{r.comment || <span className="text-ink-soft">No text</span>}</p></> },
              { head: "Status", cell: (r) => <Status status={r.isHidden ? "draft" : "published"} /> },
              { head: "Actions", hideHead: true, right: true, cell: (r) => <button type="button" className="link" disabled={busy} onClick={() => run({ url: `/admin/reviews/${r._id}`, method: "PATCH", body: { isHidden: !r.isHidden } }, r.isHidden ? "Review shown." : "Review hidden.")}>{r.isHidden ? "Show" : "Hide"}<span className="sr-only"> the review by {r.authorName}</span></button> },
            ]} />
            <Pages data={data} one="review" many="reviews" onPage={(page) => set({ page })} />
          </>
        )}
      </Ready>
    </Page>
  );
}
