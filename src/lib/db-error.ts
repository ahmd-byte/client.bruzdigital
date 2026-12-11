/**
 * Our own database rules raise P0001 with a message written for people. Anything else is a fault,
 * so it is thrown without its message, which could contain someone's data.
 */
export function refusal(error: { code: string; message: string } | null): string | undefined {
  if (!error) return undefined;
  if (error.code === "P0001") return `${error.message}.`;
  throw new Error(`Database error: ${error.code}`);
}
