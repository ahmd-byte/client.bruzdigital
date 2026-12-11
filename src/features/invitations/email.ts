import type { Email } from "@/lib/email";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** `organisation` is the client's name, or null for someone joining the team. */
export function invitationEmail(input: {
  to: string;
  fullName: string;
  organisation: string | null;
  link: string;
}): Email {
  const reason = input.organisation
    ? `Bruz Digital has invited you to follow ${input.organisation}’s projects in our client portal.`
    : "You’ve been invited to join the Bruz Digital team portal.";
  const note =
    "The link works once and expires in 7 days. If you weren’t expecting it, ignore this email.";
  return {
    to: input.to,
    subject: "Your Bruz Digital invitation",
    text: `Hi ${input.fullName},\n\n${reason}\n\nActivate your account: ${input.link}\n\n${note}`,
    html: [
      `<p>Hi ${escape(input.fullName)},</p>`,
      `<p>${escape(reason)}</p>`,
      `<p><a href="${escape(input.link)}">Activate your account</a></p>`,
      `<p>${escape(note)}</p>`,
    ].join("\n"),
  };
}
