import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API is reached through this server, so cookies and images are same-origin.
const target = process.env.API_PROXY || "http://localhost:5000";

export default defineConfig({
  // On Vercel the admin lives at /admin on the shop's address (see scripts/vercel-build.mjs).
  base: process.env.ADMIN_BASE || "/",
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true, proxy: { "/api": target, "/media": target } },
  preview: { port: 5174, strictPort: true, proxy: { "/api": target, "/media": target } },
});