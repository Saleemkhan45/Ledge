import mongoose from "mongoose";

/**
 * Newsletter sign-ups. An address counts only after its owner presses the link in the confirmation email,
 * so nobody can sign up someone else. Only a hash of the link's token is kept.
 */
const subscriberSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    status: { type: String, enum: ["pending", "subscribed", "unsubscribed"], default: "pending", index: true },
    tokenHash: { type: String, index: true },
    sentAt: Date, // when the last confirmation email went out
    confirmedAt: Date,
    unsubscribedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("Subscriber", subscriberSchema);
