import { env } from "@/lib/env";

/** Runs once when the server starts, so bad configuration is caught immediately. */
export function register() {
  env();
}
