import Notification from "../models/Notification.js";
import { permissionsFor } from "../config/permissions.js";

/** In-app notifications are secondary to the action that caused them, so failures are logged and not thrown. */
async function save(doc) {
  try {
    await Notification.create(doc);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", message: "Notification failed", reason: error.message }));
  }
}

export const notifyUser = (user, { type, title, body = "", link = "" }) =>
  user ? save({ audience: "user", user, type, title, body, link }) : Promise.resolve();

/** Reaches only staff who hold the given permission. */
export const notifyStaff = (permission, { type, title, body = "", link = "" }) =>
  save({ audience: "staff", permission, type, title, body, link });

/** Which notifications a person may see, depending on whether they are in the storefront or the admin area. */
export function visibleTo(user, audience) {
  if (audience === "admin") return { audience: "staff", permission: { $in: permissionsFor(user) } };
  return {
    $or: [{ audience: "user", user: user._id }, { audience: "customers" }],
    createdAt: { $gte: user.createdAt },
  };
}
