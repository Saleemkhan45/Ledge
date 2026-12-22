import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    audience: { type: String, enum: ["user", "customers", "staff"], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // set when audience is "user"
    permission: String, // staff alerts reach only staff holding this permission
    type: { type: String, enum: ["order", "return", "stock", "payment", "message", "contact"], required: true },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, default: "", maxlength: 2500 },
    link: { type: String, default: "" },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

notificationSchema.index({ audience: 1, user: 1, createdAt: -1 });
// Retention: notifications are removed after 180 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export default mongoose.model("Notification", notificationSchema);
