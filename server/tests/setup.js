// Imported first by every test, before any module reads the environment.
import dotenv from "dotenv";

dotenv.config({ quiet: true });
Object.assign(process.env, {
  NODE_ENV: "test",
  CLIENT_URL: "http://localhost:5173",
  ADMIN_URL: "http://localhost:5174",
  STORE_CURRENCY: "USD",
  JWT_ACCESS_SECRET: "test-access-secret-0123456789-abcdefghij",
  JWT_REFRESH_SECRET: "test-refresh-secret-0123456789-abcdefghi",
  MFA_ENCRYPTION_KEY: "test-mfa-key-0123456789-abcdefghijklmnop",
  ADMIN_MFA_REQUIRED: "true",
  // Fake values: they let signature checks run without ever reaching the real services.
  PAYMENT_SECRET_KEY: "sk_test_fake",
  PAYMENT_WEBHOOK_SECRET: "whsec_test_fake",
  EMAIL_API_KEY: "",
  CLOUDINARY_CLOUD_NAME: "",
  GOOGLE_CLIENT_ID: "",
});
