import Stripe from "stripe";
import { env, features } from "../config/env.js";
import AppError from "../utils/AppError.js";

let client;
function stripe() {
  if (!features.stripe) throw new AppError(503, "Card payment isn't available right now.", "NOT_CONFIGURED");
  client ??= new Stripe(env.stripe.secretKey, { maxNetworkRetries: 2, timeout: 15_000 });
  return client;
}

/** Lets the integration tests replace the network calls. */
export const setStripeClient = (replacement) => (client = replacement);

const returnUrl = (order, outcome) => `${env.clientUrl}/checkout/done?order=${order.orderNumber}&payment=${outcome}`;

/** The amount comes from the stored order. Nothing the browser sent about price reaches Stripe. */
export function createCheckout(order, payment) {
  return stripe().checkout.sessions.create(
    {
      mode: "payment",
      customer_email: order.email,
      client_reference_id: String(order._id),
      metadata: { orderId: String(order._id), paymentId: String(payment._id) },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: payment.currency.toLowerCase(),
            unit_amount: payment.amount,
            product_data: {
              name: `Order ${order.orderNumber}`,
              description: order.items.map((i) => `${i.quantity} × ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ""}`).join(", ").slice(0, 400),
            },
          },
        },
      ],
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60, // Stripe's minimum is 30 minutes
      success_url: returnUrl(order, "success"),
      cancel_url: returnUrl(order, "cancelled"),
    },
    { idempotencyKey: `checkout-${payment._id}` }
  );
}

export const getCheckout = (id) => stripe().checkout.sessions.retrieve(id);

/** Closes the payment page. A session that is already paid or expired cannot be closed, which is fine: the webhook reports it. */
export async function closeCheckout(id) {
  if (!id || !features.stripe) return;
  try {
    await stripe().checkout.sessions.expire(id);
  } catch (error) {
    console.warn(JSON.stringify({ level: "warn", message: "Checkout session not expired", id, reason: error.message }));
  }
}

export const createRefund = (payment, amount, key) =>
  stripe().refunds.create({ payment_intent: payment.transactionId, amount }, { idempotencyKey: `refund-${payment._id}-${key}` });

export function readWebhook(rawBody, signature) {
  try {
    return stripe().webhooks.constructEvent(rawBody, signature, env.stripe.webhookSecret);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "The webhook signature isn't valid.", "BAD_SIGNATURE");
  }
}
