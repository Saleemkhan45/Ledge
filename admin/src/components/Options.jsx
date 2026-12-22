import { Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useCan, useMoney } from "../hooks.js";
import { Field } from "./ui.jsx";

const KEY = "\u0000";
export const choicesOf = (text) => [...new Set(text.split(",").map((c) => c.trim()).filter(Boolean))];

/** Every combination of the options' choices, such as Oak / Small, Oak / Large, Walnut / Small... */
export function combinations(options) {
  const lists = options.map((o) => choicesOf(o.values)).filter((list, i) => options[i].name.trim() && list.length);
  if (!lists.length || lists.length !== options.length) return [];
  return lists.reduce((all, list) => all.flatMap((done) => list.map((choice) => [...done, choice])), [[]]);
}

/** The form's starting values for a saved product. */
export function optionValues(product, money) {
  return {
    options: (product?.options || []).map((o) => ({ name: o.name, values: o.values.join(", ") })),
    variantData: Object.fromEntries((product?.variants || []).map((v) => [v.values.join(KEY), { _id: v._id, sku: v.sku, price: money.toText(v.price), image: v.image ?? "", stock: v.stock }])),
  };
}

const skuPart = (text) => text.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 8);

/** What is sent to the server, or an error to show. */
export function optionsBody({ options, variantData, sku }, money, isNew) {
  const named = options.filter((o) => o.name.trim() || o.values.trim());
  if (named.some((o) => !o.name.trim() || !choicesOf(o.values).length)) return { error: "Give every option a name and at least one choice, or remove it." };
  const combos = combinations(named);
  const variants = [];
  for (const values of combos) {
    const saved = variantData[values.join(KEY)] || {};
    const price = money.toMinor(saved.price ?? "");
    if (Number.isNaN(price)) return { error: `Enter a price for ${values.join(" / ")}, or leave it empty to use the product's price.` };
    const stock = Number(saved.stock || 0);
    if (isNew && !(Number.isInteger(stock) && stock >= 0)) return { error: `Enter a whole number of units for ${values.join(" / ")}.` };
    variants.push({
      ...(saved._id && { _id: saved._id }),
      values,
      sku: (saved.sku || [sku, ...values.map(skuPart)].join("-")).slice(0, 40),
      price,
      image: saved.image === "" || saved.image == null ? null : Number(saved.image),
      ...(isNew && { stock }),
    });
  }
  return { options: named.map((o) => ({ name: o.name.trim(), values: choicesOf(o.values) })), variants };
}

/** Colours, sizes and the like, each combination with its own SKU, stock and, if it differs, price. */
export function Options({ form, product }) {
  const money = useMoney();
  const can = useCan();
  const { options, variantData, images } = form.values;
  const clear = () => form.setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !/^(options|variants)\b/.test(key))));
  const setOptions = (next) => {
    clear();
    form.set("options", next);
  };
  const setData = (key, change) => form.set("variantData", { ...variantData, [key]: { ...variantData[key], ...change } });
  const combos = combinations(options);
  // The server's word on the options as a whole, such as stock that must go to zero before options are added.
  const problem = Object.entries(form.errors).find(([key, message]) => message && /^(options|variants)\b/.test(key))?.[1];
  return (
    <div className="grid gap-5">
      {problem && <p role="alert" tabIndex={-1} data-field-error className="rounded-ui border border-bad/40 bg-bad/5 px-4 py-3 text-sm font-medium text-bad outline-none">{problem}</p>}
      {!options.length && <p className="text-ink-soft">Sell this in more than one colour, size or finish? Add an option, and each combination gets its own SKU and stock.</p>}
      {options.map((option, i) => (
        <div key={i} className="flex flex-wrap items-start gap-3">
          <Field label={`Option ${i + 1}`} className="min-w-0 grow basis-36" placeholder="Colour" value={option.name} maxLength={20} onChange={(e) => setOptions(options.map((o, j) => (j === i ? { ...o, name: e.target.value } : o)))} />
          <Field label="Choices" className="min-w-0 grow-[3] basis-60" placeholder="Oak, Walnut, Black" hint="Separate them with commas." value={option.values} onChange={(e) => setOptions(options.map((o, j) => (j === i ? { ...o, values: e.target.value } : o)))} />
          <button type="button" className="icon-btn mt-7" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label={`Remove option ${option.name || i + 1}`}><Trash2 size={18} strokeWidth={1.5} aria-hidden="true" /></button>
        </div>
      ))}
      {options.length < 2 && (
        <button type="button" className="link inline-flex min-h-10 items-center gap-2 justify-self-start" onClick={() => setOptions([...options, { name: "", values: "" }])}>
          <Plus size={17} strokeWidth={1.75} aria-hidden="true" />{options.length ? "Add a second option" : "Add an option"}
        </button>
      )}
      {combos.length > 0 && (
        <div className="overflow-x-auto rounded-ui border border-line" role="region" aria-label="Combinations" tabIndex={0}>
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-ivory text-ink-soft">
              <tr><th className="px-3 py-2 font-medium">Combination</th><th className="px-3 py-2 font-medium">SKU</th><th className="px-3 py-2 font-medium">Price ({money.currency})</th><th className="px-3 py-2 font-medium">{product ? "In stock" : "Starting stock"}</th><th className="px-3 py-2 font-medium">Picture</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {combos.map((values) => {
                const key = values.join(KEY);
                const row = variantData[key] || {};
                const label = values.join(" / ");
                return (
                  <tr key={key}>
                    <th scope="row" className="px-3 py-2 font-medium">{label}</th>
                    <td className="px-3 py-2"><input className="input min-h-9! w-36" aria-label={`SKU of ${label}`} placeholder="Made for you" maxLength={40} value={row.sku || ""} onChange={(e) => setData(key, { sku: e.target.value })} /></td>
                    <td className="px-3 py-2"><input className="input min-h-9! w-28" inputMode="decimal" aria-label={`Price of ${label}`} placeholder={form.values.price || "Same"} value={row.price || ""} onChange={(e) => setData(key, { price: e.target.value })} /></td>
                    <td className="px-3 py-2">
                      {product ? (row._id ? row.stock : <span className="text-ink-soft">0 when saved</span>) : <input className="input min-h-9! w-20" type="number" min="0" aria-label={`Starting stock of ${label}`} value={row.stock ?? "0"} onChange={(e) => setData(key, { stock: e.target.value })} />}
                    </td>
                    <td className="px-3 py-2">
                      <select className="input min-h-9! w-32" aria-label={`Picture of ${label}`} value={row.image ?? ""} onChange={(e) => setData(key, { image: e.target.value })}>
                        <option value="">First picture</option>
                        {images.map((_, n) => <option key={n} value={n}>Picture {n + 1}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {combos.length > 0 && (
        <p className="text-sm text-ink-soft">
          An empty price uses the product&apos;s price. An empty SKU is made from the product&apos;s SKU and the choices.
          {product && <> Stock changes go through Inventory, so every change is recorded.{can("inventory.adjust") && <> <Link className="link" to={`/inventory?q=${encodeURIComponent(product.sku)}`}>Change stock</Link></>}</>}
        </p>
      )}
    </div>
  );
}
