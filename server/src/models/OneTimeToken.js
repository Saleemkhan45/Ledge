import mongoose from "mongoose";

/** Email verification and password reset tokens. Only hashes are kept. */
const oneTimeTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: { type: String, enum: ["verify-email", "reset-password"], required: true },
    tokenHash: { type: String, required: true, unique: true },
    // The short code in the same email. Only the newest email has one, and it allows a few tries.
    codeHash: String,
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

oneTimeTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("OneTimeToken", oneTimeTokenSchema);
