import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorEmail: { type: String, default: "" },
    action: { type: String, required: true, index: true },
    entity: { type: String, default: "" },
    entityId: { type: String, default: "" },
    summary: { type: String, default: "" },
    changes: { type: mongoose.Schema.Types.Mixed },
    ip: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });

// Append-only from the application's side.
const refuse = () => {
  throw new Error("Audit logs cannot be changed or deleted");
};
auditLogSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate", "findOneAndReplace", "replaceOne", "findOneAndDelete", "deleteOne", "deleteMany"],
  { document: false, query: true },
  refuse
);
auditLogSchema.pre("save", function () {
  if (!this.isNew) refuse();
});

export default mongoose.model("AuditLog", auditLogSchema);
