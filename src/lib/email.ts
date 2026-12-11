import "server-only";
import { env } from "./env";

export type Email = { to: string; subject: string; text: string; html: string };

/**
 * Hands a message to the local mail catcher, which never delivers anything. Real delivery is not
 * built yet (decision D5), so elsewhere this does nothing. Failure is fine: the person inviting
 * always gets the link too.
 */
export async function sendEmail({ to, subject, text, html }: Email) {
  const { APP_ENV, NEXT_PUBLIC_SUPABASE_URL: url } = env();
  const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  if (!local || (APP_ENV !== "development" && APP_ENV !== "test")) return;
  try {
    await fetch("http://127.0.0.1:54324/api/v1/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        From: { Name: "Bruz Digital", Email: "portal@example.test" },
        To: [{ Email: to }],
        Subject: subject,
        Text: text,
        HTML: html,
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    console.warn("The local mail catcher is not running.");
  }
}
