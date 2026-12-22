import AppError from "../utils/AppError.js";
import User from "../models/User.js";
import { can, isStaff } from "../config/permissions.js";
import { verifyAccessToken } from "../services/tokenService.js";

const signInAgain = () => new AppError(401, "Your session has ended. Sign in again.", "UNAUTHENTICATED");

async function loadUser(req) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return false;

  const claims = verifyAccessToken(token);
  if (!claims) throw signInAgain();

  // Read on every request so that a changed role or a disabled account takes effect at once.
  const user = await User.findById(claims.sub);
  if (!user || !user.isActive || user.tokenVersion !== claims.ver) throw signInAgain();

  req.user = user;
  req.audience = claims.aud;
  req.sessionFamily = claims.fam;
  return true;
}

export async function requireAuth(req, res, next) {
  if (!(await loadUser(req))) throw signInAgain();
  next();
}

/** For routes open to guests. A bad token is still refused, so a signed-in customer is never silently treated as a guest. */
export async function optionalAuth(req, res, next) {
  await loadUser(req);
  next();
}

/** Admin routes need a session created by the admin login. A storefront session skips two-step login, so it is not enough. */
export function requireStaff(req, res, next) {
  if (req.audience !== "admin" || !isStaff(req.user)) {
    throw new AppError(403, "You don't have access to the admin area.", "FORBIDDEN");
  }
  next();
}

export const requirePermission =
  (...permissions) =>
  (req, res, next) => {
    const missing = permissions.filter((p) => !can(req.user, p));
    if (missing.length) {
      throw new AppError(403, "Your role doesn't allow this action.", "FORBIDDEN", [{ missing }]);
    }
    next();
  };
