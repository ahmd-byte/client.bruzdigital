import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cookieOptions, supabaseConfig } from "./config";

/** Acts as the signed-in person, so row security applies. Use this by default. */
export async function createClient() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured. Run: npm run db:env");
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}
