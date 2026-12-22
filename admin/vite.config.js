import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API is reached through this server, so cookies and images are same-origin.
const target = process.env.API_PROXY || "http://localhost:5000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true, proxy: { "/api": target, "/media": target } },
  preview: { port: 5174, strictPort: true, proxy: { "/api": target, "/media": target } },
});