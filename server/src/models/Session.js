import mongoose from "mongoose";

/** One row per refresh token. Rows sharing a family descend from the same login. */
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    audience: { type: String, enum: ["storefront", "admin"], required: true },
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    rotatedAt: Date,
    revokedAt: Date,
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Session", sessionSchema);
