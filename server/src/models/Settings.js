import mongoose from "mongoose";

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
  },
  { timestamps: true }
);

const Settings = mongoose.model("Settings", settingsSchema);

/** Unsaved defaults are returned until an admin saves settings for the first time. */
export async function getSettings() {
  return (await Settings.findById("store").lean()) || new Settings().toObject();
}

export default Settings;
