// Fails if anything secret or internal is about to be published in this public repo: API keys, webhook secrets,
// provider keys, real service addresses, private IP addresses. Runs in CI and before every release.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const FORBIDDEN = [
  [/pay_[0-9a-f]{8}_[A-Za-z0-9_-]{20,}/, "a payments API key"],
  [/whsec_[A-Za-z0-9_-]{20,}/, "a webhook secret"],
  [/\bre_[A-Za-z0-9]{20,}/, "a Resend API key"],
  [/\bnpg_[A-Za-z0-9]{8,}/, "a Neon database password"],
  [/postgres(ql)?:\/\/[^\s"'`]+@/, "a database connection string"],
  [/\.vercel\.app\b/, "a real deployment address"],
  [/rapidevlabs\.com|dataage\.co\.zw/, "an internal domain"],
  [/\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/, "a private IP address"],
];

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !f.startsWith("node_modules/") && f !== "scripts/check-public.mjs" && f !== "package-lock.json");

const problems = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const [re, what] of FORBIDDEN) if (re.test(text)) problems.push(`${file}: looks like ${what}`);
}
if (problems.length) {
  console.error("Not safe to publish:\n" + problems.join("\n"));
  process.exit(1);
}
console.log(`check-public: ${files.length} files clean`);
