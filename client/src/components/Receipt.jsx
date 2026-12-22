import { createPortal } from "react-dom";
import { useMoney, useStoreName } from "../hooks/index.js";
import { useSettingsQuery } from "../services/api.js";
import { formatDate } from "./ui.jsx";

const PAYMENT = {
  paid: "Paid",
  refunded: "Refunded",
  partially_refunded: "Paid, partly refunded",
  failed: "Not paid",
};

/** The printed version of an order. Invisible on the page; while printing, it is the only thing there is (see index.css). */
export function Receipt({ order }) {
  const money = useMoney();
  const storeName = useStoreName();
  const { data: settings } = useSettingsQuery();
  const a = order.shippingAddress;
  const isPaid = ["paid", "partially_refunded"].includes(order.paymentStatus);
  const totals = [
    ["Subtotal", order.subtotal],
    order.discount > 0 && [`Discount${order.coupon ? ` (${order.coupon})` : ""}`, -order.discount],
    [order.deliveryMethod === "express" ? "Express delivery" : "Delivery", order.shippingFee],
    order.tax > 0 && ["Tax", order.tax],
  ].filter(Boolean);
  return createPortal(
    <div className="receipt">
      <header className="flex items-start justify-between border-b-2 border-ink pb-6">
        <div>
          <p className="font-display text-4xl leading-none">{storeName}</p>
          {settings?.supportEmail && <p className="mt-2">{settings.supportEmail}</p>}
        </div>
        <div className="text-right">
          <p className="font-display text-2xl leading-none">{isPaid ? "Receipt" : "Order summary"}</p>
          <p className="mt-2">Order {order.orderNumber}</p>
          <p>{formatDate(order.createdAt)}</p>
        </div>
      </header>
      <div className="mt-6 grid grid-cols-2 gap-8">
        <div><p className="font-semibold">Delivery address</p><p>{a.fullName}<br />{a.address}<br />{a.city} {a.postalCode}<br />{a.country}</p></div>
        <div>
          <p className="font-semibold">Payment</p>
          <p>{order.paymentMethod === "cod" ? "Cash on delivery" : "Card"}<br />{order.status === "cancelled" ? "Order cancelled" : PAYMENT[order.paymentStatus] || (order.paymentMethod === "cod" ? "Due on delivery" : "Waiting for payment")}</p>
        </div>
      </div>
      <table className="mt-8 w-full border-collapse text-left">
        <thead><tr className="border-b border-ink">{["Item", "SKU", "Price", "Quantity", "Total"].map((h, i) => <th key={h} className={`py-2 font-semibold ${i > 1 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i._id} className="break-inside-avoid border-b border-ink/25">
              <td className="py-2.5 pr-4">{i.name}{i.variantLabel && <span className="block">{i.variantLabel}</span>}</td><td className="py-2.5 pr-4">{i.sku}</td>
              <td className="py-2.5 text-right">{money(i.unitPrice)}</td><td className="py-2.5 text-right">{i.quantity}</td><td className="py-2.5 text-right">{money(i.unitPrice * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-4 w-72 break-inside-avoid">
        {totals.map(([label, amount]) => <div key={label} className="flex justify-between py-1"><dt>{label}</dt><dd>{amount === 0 ? "Free" : money(amount)}</dd></div>)}
        <div className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-lg font-semibold"><dt>Total</dt><dd>{money(order.total)}</dd></div>
      </dl>
      <p className="mt-10">Thank you for shopping with {storeName}.</p>
    </div>,
    document.body
  );
}
