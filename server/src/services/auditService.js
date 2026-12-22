import AuditLog from "../models/AuditLog.js";

/** Records who did what. Awaited by callers, so a sensitive change without a record surfaces as an error. */
export function audit(req, action, { entity = "", entityId = "", summary = "", changes, actor } = {}) {
  const who = actor || req.user;
  return AuditLog.create({
    actor: who?._id || null,
    actorEmail: who?.email || "",
    action,
    entity,
    entityId: String(entityId),
    summary,
    changes,
    ip: req.ip || "",
  });
}

/** The fields an update really changed, as { field: { from, to } }. */
export function diff(before, after, fields) {
  const changes = {};
  for (const field of fields) {
    const from = before[field] ?? null;
    const to = after[field] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) changes[field] = { from, to };
  }
  return changes;
}
