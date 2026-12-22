import { Router } from "express";
import * as auth from "../controllers/authController.js";
import * as google from "../controllers/googleController.js";
import { requireAuth } from "../middleware/auth.js";
import { emailLimiter, loginLimiter, requireTrustedClient, resendLimiters } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";
import * as v from "../validators/index.js";

const router = Router();

router.post("/register", validate(v.register), emailLimiter, auth.register); // a mistyped form sends no email, so it does not count
router.post("/verify-email", loginLimiter, validate(v.tokenOnly), auth.verifyEmail);
router.post("/verify-code", loginLimiter, validate(v.emailCode), auth.verifyCode);
router.post("/resend-verification", validate(v.emailOnly), resendLimiters, auth.resendVerification);
router.post("/forgot-password", emailLimiter, validate(v.emailOnly), auth.forgotPassword);
router.post("/reset-password", loginLimiter, validate(v.resetPassword), auth.resetPassword);

router.post("/login", loginLimiter, validate(v.login), auth.login);
router.post("/admin/login", loginLimiter, validate(v.login), auth.adminLogin);
router.post("/admin/verify", loginLimiter, validate(v.mfaVerify), auth.adminVerifyCode);

// These two act on the refresh cookie alone, so they carry the CSRF guard.
router.post("/refresh", requireTrustedClient, auth.refresh);
router.post("/logout", requireTrustedClient, auth.logout);
router.get("/me", requireAuth, auth.me);

router.get("/google", loginLimiter, google.start);
router.get("/google/callback", loginLimiter, google.callback);

export default router;
