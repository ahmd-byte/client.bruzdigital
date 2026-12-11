import { z } from "zod";
import { optionalText } from "@/lib/forms";

export const frequencies = ["manual", "daily", "weekly", "activity"] as const;

export const frequencyNames: Record<(typeof frequencies)[number], string> = {
  manual: "Only when someone asks",
  daily: "Every evening there is news",
  weekly: "Friday evenings, if there is news",
  activity: "After a lot of activity, at most daily",
};

/** Off, or how often. */
export const settingsSchema = z.object({ frequency: z.enum(["off", ...frequencies]) });

export const requestSchema = z.object({ note: optionalText(2000) });
