import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import AppError from "../utils/AppError.js";
import { env, features } from "../config/env.js";
import { isStaff } from "../config/permissions.js";
import { revokeAll, startSession } from "../services/tokenService.js";
import { randomToken, safeEqual } from "../utils/crypto.js";

const REDIRECT = `${env.apiUrl}/api/v1/auth/google/callback`;
const COOKIE = "g_oauth";
// "lax" because Google sends the browser back to us with a top-level navigation.
const cookieOptions = { httpOnly: true, secure: env.isProd, sameSite: "lax", path: "/api/v1/auth/google", maxAge: 10 * 60_000 };
const client = () => new OAuth2Client(env.google.id, env.google.secret, REDIRECT);

export function start(req, res) {
  if (!features.google) throw new AppError(503, "Google sign-in isn't available right now.", "NOT_CONFIGURED");
  const state = randomToken();
  const verifier = randomToken();
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  res.cookie(COOKIE, `${state}.${verifier}`, cookieOptions);
  res.redirect(
    client().generateAuthUrl({
      scope: ["openid", "email", "profile"],
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    })
  );
}

export async function callback(req, res) {
  const fail = (reason) => res.redirect(`${env.clientUrl}/login?google=${reason}`);
  const [state, verifier] = (req.cookies?.[COOKIE] || "").split(".");
  res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined });

  const { code, state: returned } = req.query;
  if (typeof code !== "string" || typeof returned !== "string" || !state || !safeEqual(state, returned)) return fail("cancelled");

  try {
    const oauth = client();
    const { tokens } = await oauth.getToken({ code, codeVerifier: verifier });
    const ticket = await oauth.verifyIdToken({ idToken: tokens.id_token, audience: env.google.id });
    const user = await findOrCreate(ticket.getPayload());
    if (!user) return fail("unavailable");
    await startSession(res, user, "storefront");
    res.redirect(`${env.clientUrl}/login?google=success`);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", message: "Google sign-in failed", reason: error.message }));
    fail("failed");
  }
}

export async function findOrCreate({ sub, email, email_verified: verified, name, picture }) {
  const known = await User.findOne({ "identities.provider": "google", "identities.subject": sub });
  if (known) return known.isActive ? known : null;
  if (!email || !verified) return null;

  const identity = { provider: "google", subject: sub };
  const existing = await User.findOne({ email: email.toLowerCase() }).select("+password");
  if (!existing) {
    return User.create({ name: (name || email.split("@")[0]).slice(0, 80), email, avatar: picture || "", isVerified: true, identities: [identity] });
  }
  if (!existing.isActive || isStaff(existing)) return null;

  if (!existing.isVerified) {
    // Someone registered this address without ever proving they own it. Google has now proved who does,
    // so the password they chose must stop working.
    existing.password = undefined;
    existing.isVerified = true;
    await revokeAll(existing);
  }
  existing.identities = [...(existing.identities || []), identity];
  if (!existing.avatar && picture) existing.avatar = picture;
  await existing.save();
  return existing;
}
