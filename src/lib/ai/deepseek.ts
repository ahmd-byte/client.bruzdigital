import { z } from "zod";
import { AiError, type Provider } from "./types";

// Peak prices from api-docs.deepseek.com, 2026-12-11. Off-peak is half.
const prices = {
  "deepseek-flash": { input: 0.3, output: 1.2 },
  "deepseek-v4-pro": { input: 1.32, output: 3.96 },
};

const answerSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string(),
        message: z.object({ content: z.string().nullable() }),
      }),
    )
    .min(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative(),
    completion_tokens: z.number().int().nonnegative(),
  }),
});

const problems: Record<number, string> = {
  401: "the AI key was refused",
  402: "the AI account has no money left",
  429: "the AI is too busy",
};

type Options = {
  apiKey: string;
  baseUrl: string;
  model: keyof typeof prices;
  timeoutMs: number;
};

/** Text in, JSON out. Tools and web search are never offered. */
export function deepseek({ apiKey, baseUrl, model, timeoutMs }: Options): Provider {
  return {
    model,
    price: prices[model],
    async complete({ system, user, maxTokens, tenant }) {
      let response: Response;
      let body: unknown;
      try {
        response = await fetch(new URL("/chat/completions", baseUrl), {
          method: "POST",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            response_format: { type: "json_object" },
            thinking: { type: "disabled" },
            max_tokens: maxTokens,
            user_id: tenant,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
        body = response.ok ? await response.json() : undefined;
      } catch (error) {
        const late = error instanceof Error && error.name === "TimeoutError";
        throw new AiError(late ? "the AI took too long" : "the AI could not be reached", true);
      }
      if (!response.ok) {
        const { status } = response;
        throw new AiError(
          problems[status] ?? `the AI replied ${status}`,
          status === 429 || status >= 500,
        );
      }
      const answer = answerSchema.safeParse(body);
      if (!answer.success) throw new AiError("the AI’s reply could not be read", true);
      const { choices, usage } = answer.data;
      return {
        text: choices[0]!.message.content ?? "",
        inputTokens: usage.prompt_tokens,
        outputTokens: usage.completion_tokens,
      };
    },
  };
}
