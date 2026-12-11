import "server-only";
import { env } from "./env";
import { JobError } from "./jobs/error";

export type Email = { to: string; subject: string; text: string; html: string };

/**
 * Where messages go. "local" is the test inbox on this computer, which never delivers anything;
 * development and tests can use nothing else, whatever the other settings say.
 */
export function emailMode(): "local" | "resend" | "off" {
  const { APP_ENV, NEXT_PUBLIC_SUPABASE_URL: url, EMAIL_DELIVERY_ENABLED: enabled } = env();
  if (APP_ENV === "development" || APP_ENV === "test") {
    const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
    return local ? "local" : "off";
  }
  return enabled ? "resend" : "off";
}

async function post(url: string, headers: Record<string, string>, body: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new JobError("the email service did not answer");
  }
  // The reply may repeat the address, so only its number is kept.
  if (!response.ok) throw new JobError(`the email service refused: ${response.status}`);
}

/**
 * Sends one message. Returns false if email is switched off, and throws if sending failed.
 * Trying again with the same key cannot deliver it twice.
 */
export async function sendEmail({ to, subject, text, html }: Email, key: string) {
  const mode = emailMode();
  if (mode === "off") return false;
  if (mode === "local") {
    await post(
      "http://127.0.0.1:54324/api/v1/send",
      {},
      {
        From: { Name: "Bruz Digital", Email: "portal@example.test" },
        To: [{ Email: to }],
        Subject: subject,
        Text: text,
        HTML: html,
      },
    );
    return true;
  }
  const { RESEND_API_KEY, EMAIL_FROM_ADDRESS } = env();
  await post(
    "https://api.resend.com/emails",
    { authorization: `Bearer ${RESEND_API_KEY}`, "idempotency-key": key },
    { from: `Bruz Digital <${EMAIL_FROM_ADDRESS}>`, to: [to], subject, text, html },
  );
  return true;
}
