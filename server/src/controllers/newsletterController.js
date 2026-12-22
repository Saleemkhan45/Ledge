import Subscriber from "../models/Subscriber.js";
import AppError from "../utils/AppError.js";
import { hashToken, randomToken } from "../utils/crypto.js";
import { emails } from "../services/emailService.js";

const LINK_DAYS = 7;
const RESEND_AFTER_MS = 2 * 60_000;
const DAY = 86_400_000;

// The same answer whether or not the address was already on the list, so the form can't be used to look people up.
const SENT = "Check your inbox and press the link in our email to confirm. Nothing is sent until you do.";

export async function subscribe(req, res) {
  const { email } = req.valid.body;
  const found = await Subscriber.findOne({ email });
  if (found?.status === "subscribed") return res.status(202).json({ success: true, message: SENT });
  if (found?.status === "pending" && found.sentAt > Date.now() - RESEND_AFTER_MS) return res.status(202).json({ success: true, message: SENT });

  const token = randomToken();
  await Subscriber.updateOne(
    { email },
    { $set: { status: "pending", tokenHash: hashToken(token), sentAt: new Date() }, $unset: { unsubscribedAt: "" } },
    { upsert: true }
  );
  emails.confirmNewsletter(email, token);
  res.status(202).json({ success: true, message: SENT });
}

export async function confirm(req, res) {
  const subscriber = await Subscriber.findOne({ tokenHash: hashToken(req.valid.body.token) });
  if (!subscriber || subscriber.status === "unsubscribed") throw new AppError(400, "This link has expired. Sign up again and we'll send a new one.", "BAD_TOKEN");
  if (subscriber.status === "subscribed") return res.json({ success: true, message: "You're already on the list." });
  if (subscriber.sentAt < Date.now() - LINK_DAYS * DAY) throw new AppError(400, "This link has expired. Sign up again and we'll send a new one.", "BAD_TOKEN");

  // The confirmation link stops working; the welcome email carries a new one for unsubscribing.
  const token = randomToken();
  subscriber.set({ status: "subscribed", confirmedAt: new Date(), tokenHash: hashToken(token) });
  await subscriber.save();
  emails.newsletterWelcome(subscriber.email, token);
  res.json({ success: true, message: "We've sent you a short welcome email." });
}

export async function unsubscribe(req, res) {
  const subscriber = await Subscriber.findOne({ tokenHash: hashToken(req.valid.body.token) });
  if (!subscriber) throw new AppError(400, "This link isn't valid. Use the link in the newest email from us.", "BAD_TOKEN");
  if (subscriber.status !== "unsubscribed") {
    subscriber.set({ status: "unsubscribed", unsubscribedAt: new Date() });
    await subscriber.save();
  }
  res.json({ success: true, message: "You won't get any more newsletters from us." });
}
