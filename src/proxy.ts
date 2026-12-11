import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "@/lib/csp";
import { idleTooLong, SEEN_COOKIE } from "@/lib/idle";
import { cookieOptions, supabaseConfig } from "@/lib/supabase/config";

/** Sets the CSP, keeps the session fresh, and ends it after a long time away. It is not an access check; pages do that. */
export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);

  const next = () => {
    const response = NextResponse.next({ request: { headers } });
    response.headers.set("Content-Security-Policy", policy);
    return response;
  };
  let response = next();

  const config = supabaseConfig();
  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, cacheHeaders) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          headers.set("cookie", request.cookies.toString());
          response = next();
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(cacheHeaders).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    });
    const { data, error } = await supabase.auth.getClaims();
    const seen = request.cookies.get(SEEN_COOKIE)?.value;
    if (data && !idleTooLong(data.claims, seen)) {
      // Not after a form: Next.js reloads the page if a cookie changes, losing the form's answer.
      if (request.method === "GET") {
        response.cookies.set(SEEN_COOKIE, String(Date.now()), {
          ...cookieOptions,
          maxAge: 30 * 24 * 60 * 60,
        });
      }
    } else if (!error) {
      if (data) {
        // The page then finds nobody signed in, and asks them to.
        await supabase.auth.signOut({ scope: "local" });
        const session = request.cookies.getAll().filter(({ name }) => name.startsWith("sb-"));
        session.forEach(({ name }) => request.cookies.delete(name));
        headers.set("cookie", request.cookies.toString());
        response = next();
        session.forEach(({ name }) =>
          response.cookies.set(name, "", { ...cookieOptions, maxAge: 0 }),
        );
      }
      // Or the next person to sign in would look as if they had been away.
      if (seen) response.cookies.set(SEEN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    }
  }
  return response;
}

export const config = { matcher: ["/((?!api/|_next/static|_next/image|icon.svg|favicon.ico).*)"] };
