import { env } from "../config/env.js";

const NO_DECIMALS = ["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "VND", "VUV", "XAF", "XOF", "XPF"];
const THREE_DECIMALS = ["BHD", "JOD", "KWD", "OMR", "TND"];

/**
 * How many decimals the stored whole numbers carry. This follows the amounts Stripe expects. Intl can't be
 * asked: it reports 0 for PKR, although a rupee has 100 paisa, and the answer differs between browsers.
 */
export const minorDigits = (currency) => (NO_DECIMALS.includes(currency) ? 0 : THREE_DECIMALS.includes(currency) ? 3 : 2);

/** Decimals that are customary for the currency are always shown; others only when the amount needs them. */
export function money(minor, currency = env.currency) {
  const digits = minorDigits(currency);
  const options = { style: "currency", currency, currencyDisplay: "narrowSymbol" };
  const usual = Math.min(digits, new Intl.NumberFormat("en", options).resolvedOptions().maximumFractionDigits);
  const shown = minor % 10 ** digits ? digits : usual;
  return new Intl.NumberFormat("en", { ...options, minimumFractionDigits: shown, maximumFractionDigits: shown }).format(minor / 10 ** digits);
}

/** Plain decimal for CSV files, e.g. 1999 -> "19.99" */
export const decimal = (minor) => (minor / 10 ** minorDigits(env.currency)).toFixed(minorDigits(env.currency));

export const slugify = (text) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Quotes a CSV cell and stops spreadsheet programs from running customer-supplied text as a formula. */
export function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function paging({ page = 1, limit = 20 }) {
  return { page, limit, skip: (page - 1) * limit };
}

export const pageMeta = ({ page, limit }, total) => ({ page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
