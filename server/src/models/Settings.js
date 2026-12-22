import mongoose from "mongoose";

export const PROMO_TONES = ["forest", "sage", "sand"];

const settingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: "store" },
    storeName: { type: String, default: "Ledge", maxlength: 40 },
    supportEmail: { type: String, default: "" },
    announcement: { type: String, default: "", maxlength: 140 },
    // Amounts are in paisa: Rs 300, and free from Rs 20,000. Set your own under Settings.
    shippingFee: { type: Number, default: 30_000, min: 0 },
    freeShippingThreshold: { type: Number, default: 2_000_000, min: 0 }, // 0 turns free shipping off
    taxRateBps: { type: Number, default: 0, min: 0, max: 10_000 }, // 825 = 8.25%
    returnWindowDays: { type: Number, default: 30, min: 0 },
    codEnabled: { type: Boolean, default: true },
    // A banner near the top of the home page, shown only while it is switched on and between its first and last day.
    promo: {
      type: new mongoose.Schema(
        {
          isActive: { type: Boolean, default: false },
          title: { type: String, default: "", maxlength: 80 },
          text: { type: String, default: "", maxlength: 200 },
          linkLabel: { type: String, default: "", maxlength: 30 },
          linkUrl: { type: String, default: "", maxlength: 200 },
          tone: { type: String, enum: PROMO_TONES, default: "forest" },
          startsAt: { type: Date, default: null },
          endsAt: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
  },
  { timestamps: true }
);

const Settings = mongoose.model("Settings", settingsSchema);

/** What the store shows of the banner right now, or null when it is off, unfinished or outside its dates. */
export function livePromo(promo, now = new Date()) {
  if (!promo?.isActive || !promo.title) return null;
  if (promo.startsAt && new Date(promo.startsAt) > now) return null;
  if (promo.endsAt && new Date(promo.endsAt) < now) return null;
  const { title, text, linkLabel, linkUrl, tone } = promo;
  return { title, text, linkLabel, linkUrl, tone };
}

/** Unsaved defaults are returned until an admin saves settings for the first time. */
export async function getSettings() {
  return (await Settings.findById("store").lean()) || new Settings().toObject();
}

export default Settings;
