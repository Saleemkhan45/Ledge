import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API is reached through this server, so cookies and images are same-origin.
const target = process.env.API_PROXY || "http://localhost:5000";
// index.html uses it for full picture addresses in link previews; scripts/vercel-build.mjs sets it for the live site.
process.env.VITE_SITE_URL ??= "";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true, proxy: { "/api": target, "/media": target } },
  preview: { port: 5173, strictPort: true, proxy: { "/api": target, "/media": target } },
});