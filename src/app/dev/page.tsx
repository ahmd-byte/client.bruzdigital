import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Wordmark } from "@/components/shared/wordmark";
import { Button, buttonStyles } from "@/components/ui/button";
import { landingPath } from "@/features/auth/access";
import { signOut } from "@/features/auth/actions";
import { getAccess } from "@/features/auth/session";
import { CopyValue } from "./copy-value";
import { currentCode, readDemo } from "./demo";
import { KeepCodeFresh } from "./keep-code-fresh";

export const metadata: Metadata = { title: "Try the portal" };

const link = "font-medium text-brand underline underline-offset-4";

function Person({
  title,
  about,
  children,
}: {
  title: string;
  about: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-panel border border-line bg-white p-5">
      <h2 className="text-lead font-semibold">{title}</h2>
      <p className="mt-1 mb-4 text-muted">{about}</p>
      {children}
    </section>
  );
}

const SignIn = () => (
  <Link href="/sign-in" target="_blank" className={buttonStyles({ className: "mt-4 w-full" })}>
    Open sign-in (new tab)
  </Link>
);

/** A way in for someone trying the portal on their own computer. */
export default async function TryPage() {
  const [access, head] = await Promise.all([getAccess(), headers()]);
  const signedIn = access.kind === "staff" || access.kind === "client";
  const here = /^localhost(:\d+)?$/.test(head.get("host") ?? "");
  const demo = here ? readDemo() : null;

  return (
    <main className="mx-auto grid max-w-[55rem] gap-8 px-4 py-10 sm:px-8">
      <div>
        <Wordmark />
        <h1 className="mt-6 text-title font-semibold">Try the portal</h1>
        <p className="max-w-prose text-muted">
          Sign in as a made-up client or admin. This page and these people exist only on your
          computer.
        </p>
      </div>

      {signedIn ? (
        <section className="rounded-panel border border-line bg-white p-5">
          <h2 className="text-lead font-semibold">You’re signed in as {access.name}</h2>
          <p className="mt-1 mb-4">Sign out first to try someone else.</p>
          <div className="flex flex-wrap gap-3">
            <Link href={landingPath(access)} className={buttonStyles()}>
              Open the portal
            </Link>
            <form action={signOut}>
              <Button type="submit" variant="secondary">
                Sign out
              </Button>
            </form>
          </div>
        </section>
      ) : null}

      {demo ? (
        <>
          {!signedIn && <KeepCodeFresh />}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Person
              title="As a client"
              about="See progress, read updates and approve the homepage design."
            >
              <ul className="divide-y divide-line border-y border-line">
                <CopyValue label="Client email" value={demo.DEMO_CLIENT_EMAIL} />
                <CopyValue label="Client password" value={demo.DEMO_CLIENT_PASSWORD} />
              </ul>
              <SignIn />
            </Person>
            <Person
              title="As Bruz Digital"
              about="Manage clients, projects, approvals and AI drafts."
            >
              <ul className="divide-y divide-line border-y border-line">
                <CopyValue label="Admin email" value={demo.DEMO_ADMIN_EMAIL} />
                <CopyValue label="Admin password" value={demo.DEMO_ADMIN_PASSWORD} />
                <CopyValue
                  label="6-digit code (changes every 30 seconds)"
                  value={currentCode(demo.DEMO_ADMIN_SECRET)}
                />
              </ul>
              <SignIn />
            </Person>
          </div>
        </>
      ) : (
        <p className="max-w-prose">
          {here ? (
            <>
              There’s nobody to sign in as yet. Run <code>npm run demo</code> in the project’s
              folder, then reload this page.
            </>
          ) : (
            <>Open this page at localhost to see the sign-in details.</>
          )}
        </p>
      )}

      <section>
        <h2 className="font-semibold">Or just look, without signing in</h2>
        <ul className="mt-2 grid gap-1">
          {[
            ["/dev/client", "Client layout"],
            ["/dev/admin", "Admin layout"],
            ["/dev/design", "Colours, type and buttons"],
          ].map(([href, name]) => (
            <li key={href}>
              <Link href={href!} className={`${link} inline-block py-1`}>
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
