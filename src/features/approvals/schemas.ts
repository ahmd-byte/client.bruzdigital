import { z } from "zod";
import { optionalDate, optionalId, optionalText, requiredText } from "@/lib/forms";

const badLink = "Enter a secure web address, like https://preview.company.com.";

/** Only https, so a link can never run anything or send the client somewhere unencrypted. */
export const previewField = z
  .string()
  .trim()
  .transform((value) => (value && !/^[a-z][a-z0-9+.-]*:/i.test(value) ? `https://${value}` : value))
  .pipe(
    z.union(
      [
        z.literal(""),
        z
          .url({ protocol: /^https$/, hostname: z.regexes.domain, error: badLink })
          .max(500, "Use 500 characters or fewer.")
          .refine((value) => {
            if (!URL.canParse(value)) return false;
            const { username, password } = new URL(value);
            return !username && !password;
          }, "Leave out any username or password."),
      ],
      badLink,
    ),
  )
  .transform((value) => (value ? new URL(value).href : null));

export const versionSchema = z.object({
  description: requiredText(3000, "Say what the client is looking at."),
  instructions: optionalText(2000),
  previewUrl: previewField,
  dueDate: optionalDate,
});

export const deliverableSchema = versionSchema.extend({
  title: requiredText(160, "Give it a name."),
  milestoneId: optionalId,
});

/** The form carries the ID, so sending it twice cannot create two. */
export const newDeliverableSchema = deliverableSchema.extend({ id: z.uuid() });

export const approveSchema = z.object({ feedback: optionalText(3000) });
export const changesSchema = z.object({
  feedback: requiredText(3000, "Tell us what you’d like changed."),
});
