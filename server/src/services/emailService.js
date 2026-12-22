import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { env, features } from "../config/env.js";
import { getSettings } from "../models/Settings.js";
import { inBackground } from "../utils/background.js";
import { escapeHtml, money } from "../utils/format.js";

const isLocal = /^(localhost|127\.0\.0\.1)$/.test(env.smtp.host);
let mailbox;
/** Sends through an ordinary mailbox, such as Gmail. The connection is always encrypted. */
function sendFromMailbox(message, storeName) {
  mailbox ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    requireTLS: !isLocal,
    auth: { user: env.smtp.user, pass: env.smtp.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  return mailbox.sendMail({ ...message, from: { name: storeName, address: env.smtp.user } });
}

async function sendFromResend(message) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.email.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.email.from, ...message }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Email provider answered ${response.status}`);
}

async function deliver({ to, subject, heading, lines, code, button, note }) {
  const { storeName } = await getSettings();
  const text = [heading, "", ...lines, ...(code ? ["", code] : []), ...(button ? ["", `${button.label}: ${button.url}`] : []), ...(note ? ["", note] : []), "", storeName].join("\n");

  // Automated tests use made-up addresses, so they never send anything.
  if (!features.email || env.isTest) {
    if (!env.isProd && !env.isTest) console.log(`\n--- email to ${to} ---\nSubject: ${subject}\n${text}\n--- end ---\n`);
    return;
  }

  const html = `<div style="background:#f7f6f2;padding:32px 16px"><div style="max-width:520px;margin:0 auto;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.6;color:#171916">
<p style="margin:0 0 24px;font-family:Georgia,serif;font-size:24px">${escapeHtml(storeName)}</p>
<div style="background:#fdfcf9;border:1px solid #e0ddd5;border-radius:3px;padding:32px 28px">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:400;font-size:28px;line-height:1.2">${escapeHtml(heading)}</h1>
${lines.map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join("\n")}
${code ? `<p style="margin:24px 0;padding:18px 12px;background:#e9e5da;border-radius:3px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:34px;line-height:1.2;letter-spacing:8px;text-indent:8px">${escapeHtml(code)}</p>` : ""}
${button ? `<p style="margin:28px 0 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#294c3b;color:#ffffff;padding:14px 24px;border-radius:3px;text-decoration:none;font-weight:500">${escapeHtml(button.label)}</a></p>` : ""}
${note ? `<p style="margin:28px 0 0;font-size:14px;color:#66635c">${escapeHtml(note)}</p>` : ""}
</div></div></div>`;

  // The ID keeps Gmail from stacking similar emails into one conversation, where it hides the repeated parts, buttons included.
  const message = { to, subject, html, text, headers: { "X-Entity-Ref-ID": randomUUID() } };
  await (env.smtp.user && env.smtp.password ? sendFromMailbox(message, storeName) : sendFromResend(message));
}

/** Says in plain words what to do about a problem with the mailbox. Never repeats the password. */
export function explainEmailProblem(error) {
  if (error.code === "EAUTH") return "The mailbox refused the sign-in. SMTP_PASSWORD must be a 16-letter app password from Google, not your normal Gmail password, and SMTP_USER must be the same Gmail address.";
  if (["ETIMEDOUT", "ECONNECTION", "ESOCKET", "EDNS", "ECONNRESET"].includes(error.code)) return `Couldn't reach ${env.smtp.host}. Check your internet connection and try again.`;
  return error.message;
}

export const sendTestEmail = (to) =>
  deliver({ to, subject: "Your store can send email", heading: "Email works", lines: ["Confirmation links, order updates and password resets will now arrive like this message."] });

/** Email must never undo or delay a completed order, so failures are logged and not thrown. Resolves to whether it was sent. */
export function sendEmail(message) {
  return inBackground(
    deliver(message).then(
      () => true,
      (error) => {
        console.error(JSON.stringify({ level: "error", message: "Email failed", subject: message.subject, reason: explainEmailProblem(error) }));
        return false;
      }
    )
  );
}

export const orderUrl = (order) =>
  order.user ? `${env.clientUrl}/account/orders/${order._id}` : `${env.clientUrl}/track?order=${order.orderNumber}`;

/** "3 to 5 working days" */
const workingDays = ({ min, max }) => {
  if (max === 0) return "the same day";
  const last = `${max} working day${max === 1 ? "" : "s"}`;
  return min === max ? last : `${min} to ${last}`;
};

export const emails = {
  verify: (user, { token, code }) =>
    sendEmail({
      to: user.email,
      subject: `${code} is your confirmation code`,
      heading: `Welcome, ${user.name}`,
      lines: ["Enter this code on the page where you signed up, or press the button."],
      code,
      button: { label: "Confirm email", url: `${env.clientUrl}/verify-email#${token}` },
      note: "The code and the button work for 24 hours. If you asked for more than one email, use the newest code. If you didn't create an account, ignore this email.",
    }),
  changeEmail: (user, email, code) =>
    sendEmail({
      to: email,
      subject: `${code} is your code to change your email`,
      heading: "Confirm your new email address",
      lines: [`${user.name}, enter this code in your account to use this address from now on.`],
      code,
      note: "The code works for 30 minutes. If you didn't ask for this, ignore this email and nothing changes.",
    }),
  emailChanged: (user, email) =>
    sendEmail({
      to: user.email,
      subject: "Your email address was changed",
      heading: "Your email address was changed",
      lines: [`${user.name}, your account now uses ${email}. Every other device was signed out.`, "If you didn't do this, contact us straight away so we can lock the account."],
      button: { label: "Contact us", url: `${env.clientUrl}/contact` },
    }),
  alreadyRegistered: (user) =>
    sendEmail({
      to: user.email,
      subject: "You already have an account",
      heading: "You already have an account",
      lines: ["Someone tried to create an account with this email address. If it was you, sign in, or reset your password if you've forgotten it.", "If it wasn't you, there is nothing to do."],
      button: { label: "Sign in", url: `${env.clientUrl}/login` },
    }),
  resetPassword: (user, token, baseUrl) =>
    sendEmail({
      to: user.email,
      subject: "Reset your password",
      heading: "Reset your password",
      lines: ["Use this link within the next hour to choose a new password. If you didn't ask for it, ignore this email and your password stays the same."],
      button: { label: "Choose a new password", url: `${baseUrl}/reset-password#${token}` },
    }),
  staffInvite: (user, token) =>
    sendEmail({
      to: user.email,
      subject: "You've been given admin access",
      heading: `Hello, ${user.name}`,
      lines: ["An account for the store's admin area has been created for you. Choose a password within 3 days to start using it."],
      button: { label: "Choose a password", url: `${env.adminUrl}/reset-password#${token}` },
    }),
  backInStock: (to, product) =>
    sendEmail({
      to,
      subject: `${product.name} is back in stock`,
      heading: `${product.name} is back`,
      lines: [`You asked us to tell you when it can be ordered again. It costs ${money(product.price)}.`],
      button: { label: "See it in the store", url: `${env.clientUrl}/products/${product.slug}` },
      note: "We can't hold one for you, so it may sell out again. This is the only email we send for this request.",
    }),
  confirmNewsletter: (to, token) =>
    sendEmail({
      to,
      subject: "Confirm your newsletter sign-up",
      heading: "One more step",
      lines: ["Press the button to start getting our newsletter: new pieces, restocks and the occasional sale, about twice a month."],
      button: { label: "Confirm sign-up", url: `${env.clientUrl}/newsletter/confirm#${token}` },
      note: "The button works for 7 days. If you didn't sign up, ignore this email and you won't hear from us.",
    }),
  newsletterWelcome: (to, token) =>
    sendEmail({
      to,
      subject: "You're on the list",
      heading: "You're on the list",
      lines: ["Thanks for signing up. You'll hear from us when there's something worth telling you, about twice a month."],
      button: { label: "See what's new", url: `${env.clientUrl}/products?sort=newest` },
      note: `To stop getting the newsletter, open ${env.clientUrl}/newsletter/unsubscribe#${token}`,
    }),
  orderConfirmed: (order) =>
    sendEmail({
      to: order.email,
      subject: `Order ${order.orderNumber} is confirmed`,
      heading: "Thanks for your order",
      lines: [
        `We've received order ${order.orderNumber}.`,
        ...order.items.map((item) => `${item.quantity} × ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""}: ${money(item.unitPrice * item.quantity, order.currency)}`),
        `${order.deliveryMethod === "express" ? "Express" : "Standard"} delivery: ${order.shippingFee ? money(order.shippingFee, order.currency) : "free"}${order.deliveryDays?.max != null ? `, usually ${workingDays(order.deliveryDays)} once sent` : ""}.`,
        `Total: ${money(order.total, order.currency)}${order.paymentMethod === "cod" ? ", to be paid in cash on delivery" : ", paid"}.`,
      ],
      button: { label: "View your order", url: orderUrl(order) },
    }),
  orderUpdate: (order, heading, lines) =>
    sendEmail({
      to: order.email,
      subject: `${heading} (${order.orderNumber})`,
      heading,
      lines,
      button: { label: "View your order", url: orderUrl(order) },
    }),
};
