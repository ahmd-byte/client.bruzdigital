import { email } from "@/lib/email-template";

/** `organisation` is the client's name, or null for someone joining the team. */
export const invitationEmail = (input: {
  to: string;
  fullName: string;
  organisation: string | null;
  link: string;
}) =>
  email({
    ...input,
    subject: "Your Bruz Digital invitation",
    line: input.organisation
      ? `Bruz Digital has invited you to follow ${input.organisation}’s projects in our client portal.`
      : "You’ve been invited to join the Bruz Digital team portal.",
    action: "Activate your account",
    note: "The link works once and expires in 7 days. If you weren’t expecting it, ignore this email.",
  });
