import type { Email } from "./email";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Plain on purpose: it reads the same in every email program. */
export function email(input: {
  to: string;
  fullName: string;
  subject: string;
  line: string;
  action: string;
  link: string;
  note: string;
}): Email {
  const { to, fullName, subject, line, action, link, note } = input;
  return {
    to,
    subject,
    text: `Hi ${fullName},\n\n${line}\n\n${action}: ${link}\n\n${note}`,
    html: [
      '<div style="max-width:32rem;font:16px/1.5 Arial,sans-serif;color:#0b1f33">',
      `<p>Hi ${escape(fullName)},</p>`,
      `<p>${escape(line)}</p>`,
      `<p><a href="${escape(link)}" style="color:#163a8c;font-weight:bold">${escape(action)}</a></p>`,
      `<p style="color:#56657a;font-size:14px">${escape(note)}</p>`,
      "</div>",
    ].join("\n"),
  };
}
