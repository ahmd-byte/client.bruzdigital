export type Purpose = "draft" | "review";

export type Request = {
  purpose: Purpose;
  system: string;
  user: string;
  maxTokens: number;
  /** A code for the client, so the AI company keeps their data apart. Never a name. */
  tenant: string;
};

export type Answer = { text: string; inputTokens: number; outputTokens: number };

export type Provider = {
  model: string;
  /** The most a call can cost, per million tokens, in US dollars. */
  price: { input: number; output: number };
  complete(request: Request): Promise<Answer>;
};

/**
 * The AI could not answer. `again` says whether waiting may help. The message is stored and shown
 * to staff, so it must never contain anyone's data.
 */
export class AiError extends Error {
  constructor(
    message: string,
    readonly again: boolean,
  ) {
    super(message);
  }
}
