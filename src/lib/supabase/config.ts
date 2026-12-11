/** Read directly from process.env so the proxy can use it too. */
export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/** Sessions are read only on the server, so scripts in the page never see them. */
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
  path: "/",
} as const;
