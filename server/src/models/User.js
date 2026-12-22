import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { ROLES } from "../config/permissions.js";

export const addressFields = {
  fullName: { type: String, trim: true },
  phone: { type: String, trim: true },
  address: { type: String, trim: true },
  city: { type: String, trim: true },
  postalCode: { type: String, trim: true },
  country: { type: String, trim: true },
};

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    avatar: { type: String, default: "" },
    phone: { type: String, default: "", trim: true },

    role: { type: String, enum: ROLES, default: "customer", index: true },
    permissions: [{ type: String }],
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    // Linked sign-in providers. The provider's password never reaches us.
    identities: {
      type: [{ _id: false, provider: { type: String, enum: ["google"] }, subject: String }],
      default: undefined,
    },

    addresses: [{ label: { type: String, trim: true, default: "" }, ...addressFields, isDefault: { type: Boolean, default: false } }],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],

    failedLogins: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    // Raised on password, role or status changes. Access tokens carrying an older value are refused.
    tokenVersion: { type: Number, default: 0 },

    mfa: {
      enabled: { type: Boolean, default: false },
      secret: { type: String, select: false },
      lastStep: { type: Number, default: 0, select: false },
      recoveryCodes: { type: [String], select: false, default: undefined },
    },
    deletedAt: Date,
  },
  { timestamps: true }
);

userSchema.index(
  { "identities.provider": 1, "identities.subject": 1 },
  { unique: true, partialFilterExpression: { "identities.subject": { $exists: true } } }
);

userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.checkPassword = function (candidate) {
  return this.password ? bcrypt.compare(candidate, this.password) : Promise.resolve(false);
};

export default mongoose.model("User", userSchema);
