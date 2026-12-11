// Creates the first super admin invitation on the LOCAL database and prints the link.
// Usage: npm run admin:invite -- you@example.com "Your Name"
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  console.error("This script only works with the local database.");
  process.exit(1);
}
const [email, name] = process.argv.slice(2);
if (!email || !name) {
  console.error('Usage: npm run admin:invite -- you@example.com "Your Name"');
  process.exit(1);
}
const token = randomBytes(32).toString("base64url");
const { error } = await createClient(url, process.env.SUPABASE_SECRET_KEY).rpc(
  "create_invitation",
  {
    p_kind: "staff",
    p_email: email,
    p_full_name: name,
    p_token_hash: createHash("sha256").update(token).digest("hex"),
    p_staff_role: "super_admin",
  },
);
if (error) {
  console.error(error.message);
  process.exit(1);
}
console.log(`Open this within 7 days:\n${process.env.NEXT_PUBLIC_APP_URL}/invite/${token}`);
