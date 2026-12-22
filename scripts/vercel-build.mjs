// Builds one folder for Vercel: the shop at /, the admin at /admin and the product pictures at /media.
import { execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";

const run = (command, extra = {}) => execSync(command, { stdio: "inherit", env: { ...process.env, ...extra } });

// Link previews need full addresses, so the shop page is built with the site's own (client/index.html).
const vercelSite = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "";
const site = (process.env.CLIENT_URL || vercelSite).trim().replace(/\/+$/, "");

rmSync("dist", { recursive: true, force: true });
run("npm --prefix client run build", { VITE_SITE_URL: site });
run("npm --prefix admin run build", { ADMIN_BASE: "/admin/" });

cpSync("client/dist", "dist", { recursive: true });
cpSync("admin/dist", "dist/admin", { recursive: true });
cpSync("server/public/media", "dist/media", { recursive: true });
console.log("Built dist/ for Vercel");
