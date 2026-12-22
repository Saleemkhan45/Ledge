import { createPortal } from "react-dom";
import { useMoney } from "../hooks.js";
import { formatDate } from "./ui.jsx";

function paymentText(order, payment) {
  if (order.status === "cancelled") return "Order cancelled";
  const cash = order.paymentMethod === "cod";
  switch (order.paymentStatus) {
    case "paid": return cash ? "Paid in cash on delivery" : "Paid by card";
    case "partially_refunded": return `Paid ${cash ? "in cash" : "by card"}, partly refunded`;
    case "refunded": return "Refunded in full";
    case "failed": return "Card payment failed";
    default: return cash ? "To be paid in cash on delivery" : payment ? "Waiting for card payment" : "Not paid yet";
  }
}

/** The printed invoice for one order. Invisible on screen; while printing, it is the only thing on the page (see index.css). */
export function Invoice({ order, payment, seller }) {
  const money = useMoney();
  const a = order.shippingAddress;
  const refunded = payment?.refundedAmount || 0;
  const totals = [
    ["Subtotal", money(order.subtotal)],
    order.discount > 0 && [`Discount${order.coupon ? ` (${order.coupon})` : ""}`, `−${money(order.discount)}`],
    [order.deliveryMethod === "express" ? "Express delivery" : "Delivery", order.shippingFee ? money(order.shippingFee) : "Free"],
    order.tax > 0 && ["Tax", money(order.tax)],
  ].filter(Boolean);
  return createPortal(
    <div className="invoice">
      <header className="flex items-start justify-between gap-10 border-b-2 border-ink pb-6">
        <div>
          <p className="font-display text-4xl leading-none">{seller.storeName}</p>
          {seller.businessAddress && <p className="mt-3 whitespace-pre-line">{seller.businessAddress}</p>}
          {seller.supportEmail && <p className={seller.businessAddress ? "" : "mt-3"}>{seller.supportEmail}</p>}
          {seller.taxNumber && <p>Tax registration number: {seller.taxNumber}</p>}
        </div>
        <dl className="shrink-0 text-right">
          <dt className="sr-only">Document</dt><dd className="font-display text-3xl leading-none">Invoice</dd>
          <div className="mt-3"><dt className="inline">Number </dt><dd className="inline">{order.orderNumber}</dd></div>
          <div><dt className="inline">Date </dt><dd className="inline">{formatDate(order.createdAt)}</dd></div>
        </dl>
      </header>
      <div className="mt-6 grid grid-cols-3 gap-8">
        <div><p className="font-semibold">Billed to</p><p>{order.user?.name || a.fullName}<br />{order.email}{a.phone && <><br />{a.phone}</>}</p></div>
        <div><p className="font-semibold">Delivered to</p><p>{a.fullName}<br />{a.address}<br />{a.city} {a.postalCode}<br />{a.country}</p></div>
        <div><p className="font-semibold">Payment</p><p>{paymentText(order, payment)}</p></div>
      </div>
      <table className="mt-8 w-full border-collapse text-left">
        <thead><tr className="border-b border-ink">{["Item", "SKU", "Unit price", "Quantity", "Amount"].map((h, i) => <th key={h} scope="col" className={`py-2 font-semibold ${i > 1 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {order.items.map((i, n) => (
            <tr key={i._id || n} className="break-inside-avoid border-b border-ink/25">
              <td className="py-2.5 pr-4">{i.name}{i.variantLabel && <span className="block">{i.variantLabel}</span>}</td>
              <td className="py-2.5 pr-4">{i.sku}</td>
              <td className="py-2.5 text-right">{money(i.unitPrice)}</td>
              <td className="py-2.5 text-right">{i.quantity}</td>
              <td className="py-2.5 text-right">{money(i.unitPrice * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-4 w-80 break-inside-avoid">
        {totals.map(([label, value]) => <div key={label} className="flex justify-between py-1"><dt>{label}</dt><dd>{value}</dd></div>)}
        <div className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-lg font-semibold"><dt>Total</dt><dd>{money(order.total)}</dd></div>
        {refunded > 0 && (
          <>
            <div className="flex justify-between pt-2"><dt>Refunded</dt><dd>−{money(refunded)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Paid after refunds</dt><dd>{money(order.total - refunded)}</dd></div>
          </>
        )}
      </dl>
      {order.status === "cancelled" && <p className="mt-8 font-semibold">This order was cancelled.</p>}
      <p className="mt-10">Thank you for shopping with {seller.storeName}.</p>
    </div>,
    document.body
  );
}
