// Usage: npm run create-admin -- you@example.com "Your Name"
// Creates a super admin, or resets the password of an existing one.
import mongoose from "mongoose";
import { connectDb } from "../config/db.js";
import { env, findEnvProblems } from "../config/env.js";
import { isStaff } from "../config/permissions.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import { revokeAll } from "../services/tokenService.js";

/** Reads a line without showing it, so the password stays out of the screen and the shell history. */
function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return reject(new Error("Run this in a terminal so you can type a password."));
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") process.exit(130);
        if (char === "\r" || char === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return resolve(value);
        }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const [email, name = "Store owner"] = process.argv.slice(2);
  if (!/^\S+@\S+\.\S+$/.test(email || "")) throw new Error('Add your email address: npm run create-admin -- you@example.com "Your Name"');
  const problems = findEnvProblems();
  if (problems.length) throw new Error(problems.join("\n"));
  await connectDb(env.mongoUri);

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing && !isStaff(existing)) throw new Error("That address belongs to a customer account. Use a separate address for the admin area.");

  const password = await askHidden("Choose a password (at least 10 characters): ");
  if (password.length < 10 || Buffer.byteLength(password) > 72) throw new Error("The password must have 10 to 72 characters.");
  if ((await askHidden("Type it again: ")) !== password) throw new Error("The passwords don't match.");

  const user = existing || new User({ email, name });
  user.set({ password, role: "super_admin", isVerified: true, isActive: true });
  if (existing) await revokeAll(user);
  await user.save();
  await AuditLog.create({ action: "staff.create", entity: "User", entityId: String(user._id), summary: `${user.email} as super_admin, from the command line` });
  console.log(`Done. Sign in at ${env.adminUrl} as ${user.email}.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
