import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import Product from "../models/Product.js";
import Return from "../models/Return.js";
import User from "../models/User.js";
import { env } from "../config/env.js";
import { can } from "../config/permissions.js";
import { audit } from "../services/auditService.js";
import { csvCell, decimal } from "../utils/format.js";

const DAY = 24 * 60 * 60 * 1000;
const dayKey = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: env.timezone }).format(date); // YYYY-MM-DD
const byDay = (field) => ({ $dateToString: { format: "%Y-%m-%d", date: field, timezone: env.timezone } });
const COLLECTED = ["paid", "partially_refunded", "refunded"];

/** Money received minus money refunded, by the day it was received. Unpaid cash-on-delivery orders are not revenue yet. */
async function salesByDay(from, to = new Date()) {
  const rows = await Payment.aggregate([
    { $match: { status: { $in: COLLECTED }, paidAt: { $gte: from, $lt: to } } },
    { $group: { _id: byDay("$paidAt"), revenue: { $sum: { $subtract: ["$amount", "$refundedAmount"] } }, payments: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r]));
}

const sumRevenue = (map) => [...map.values()].reduce((total, day) => total + day.revenue, 0);

export async function dashboard(req, res) {
  const days = req.valid.query.days || 30;
  const now = new Date();
  const from = new Date(now.getTime() - days * DAY);
  const previousFrom = new Date(from.getTime() - days * DAY);
  const showMoney = can(req.user, "reports.read");

  const [sales, previousSales, orders, previousOrders, customers, statuses, lowStock, openReturns, recentOrders] = await Promise.all([
    showMoney ? salesByDay(from) : new Map(),
    showMoney ? salesByDay(previousFrom, from) : new Map(),
    Order.countDocuments({ createdAt: { $gte: from }, status: { $ne: "cancelled" } }),
    Order.countDocuments({ createdAt: { $gte: previousFrom, $lt: from }, status: { $ne: "cancelled" } }),
    User.countDocuments({ role: "customer", createdAt: { $gte: from } }),
    Order.aggregate([{ $match: { status: { $in: ["pending", "confirmed", "processing", "shipped"] } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Product.find({ isArchived: false, isActive: true, $expr: { $lte: ["$stock", "$lowStockThreshold"] } }).select("name sku stock images").sort({ stock: 1 }).limit(6).lean(),
    Return.countDocuments({ status: { $in: ["requested", "approved", "received"] } }),
    can(req.user, "orders.read")
      ? Order.find().select("orderNumber shippingAddress.fullName total currency status createdAt").sort({ createdAt: -1 }).limit(6).lean()
      : [],
  ]);

  const series = [];
  const seen = new Set();
  for (let t = from.getTime(); t <= now.getTime(); t += DAY / 2) {
    const date = dayKey(new Date(t));
    if (!seen.has(date)) series.push({ date, revenue: sales.get(date)?.revenue || 0, previous: previousSales.get(dayKey(new Date(t - days * DAY)))?.revenue || 0 });
    seen.add(date);
  }

  res.json({
    success: true,
    days,
    currency: env.currency,
    revenue: showMoney ? { total: sumRevenue(sales), previous: sumRevenue(previousSales), series } : null,
    orders: { total: orders, previous: previousOrders },
    newCustomers: customers,
    openOrders: Object.fromEntries(statuses.map((s) => [s._id, s.count])),
    openReturns,
    lowStock,
    recentOrders,
  });
}

export async function reports(req, res) {
  const days = req.valid.query.days || 30;
  const from = new Date(Date.now() - days * DAY);
  const placed = { createdAt: { $gte: from }, status: { $ne: "cancelled" } };

  const [sales, topProducts, topCustomers, totals, cancelled] = await Promise.all([
    salesByDay(from),
    Order.aggregate([
      { $match: placed },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", name: { $last: "$items.name" }, sku: { $last: "$items.sku" }, units: { $sum: "$items.quantity" }, sales: { $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] } } } },
      { $sort: { sales: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    Order.aggregate([
      { $match: placed },
      { $group: { _id: "$email", orders: { $sum: 1 }, spent: { $sum: "$total" } } },
      { $sort: { spent: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    Order.aggregate([
      { $match: placed },
      { $group: { _id: null, orders: { $sum: 1 }, value: { $sum: "$total" }, discount: { $sum: "$discount" }, shipping: { $sum: "$shippingFee" }, tax: { $sum: "$tax" } } },
    ]),
    Order.countDocuments({ createdAt: { $gte: from }, status: "cancelled" }),
  ]);

  const { _id, ...sum } = totals[0] || { orders: 0, value: 0, discount: 0, shipping: 0, tax: 0 };
  res.json({
    success: true,
    days,
    currency: env.currency,
    netRevenue: sumRevenue(sales),
    totals: { ...sum, cancelled, average: sum.orders ? Math.round(sum.value / sum.orders) : 0 },
    topProducts,
    topCustomers,
  });
}

export async function exportOrders(req, res) {
  const days = req.valid.query.days || 30;
  const from = new Date(Date.now() - days * DAY);
  await audit(req, "report.export", { entity: "Order", summary: `Orders from the last ${days} days` });

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="orders-${dayKey(new Date())}.csv"`);
  const row = (cells) => `${cells.map(csvCell).join(",")}\r\n`;
  res.write(`\uFEFF${row(["Order", "Date", "Email", "Status", "Payment", "Method", "Subtotal", "Discount", "Shipping", "Tax", "Total", "Currency"])}`);
  for await (const o of Order.find({ createdAt: { $gte: from } }).sort({ createdAt: 1 }).lean().cursor()) {
    res.write(
      row([o.orderNumber, o.createdAt.toISOString(), o.email, o.status, o.paymentStatus, o.paymentMethod, ...[o.subtotal, o.discount, o.shippingFee, o.tax, o.total].map(decimal), o.currency])
    );
  }
  res.end();
}
