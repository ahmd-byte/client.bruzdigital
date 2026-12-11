import type { z } from "zod";
import { AiError, type Provider, type Request } from "./types";

/** Keeps the accounts. `start` throws an AiError if the call may not be made. */
export type Meter = {
  start(purpose: Request["purpose"], model: string, mostUsd: number): Promise<string>;
  finish(
    id: string,
    result: { cost?: number; input?: number; output?: number; error?: string },
  ): Promise<void>;
};

export function costUsd(price: Provider["price"], input: number, output: number) {
  return (input * price.input + output * price.output) / 1_000_000;
}

/** Deliberately high: most text has far fewer tokens than bytes. */
const mostTokens = (text: string) => new TextEncoder().encode(text).length;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

type Options<T> = {
  provider: Provider;
  meter: Meter;
  request: Request;
  schema: z.ZodType<T>;
  /** Says what is wrong with an answer that has the right shape, if anything. */
  check?: (value: T) => string | undefined;
  retries: number;
};

/** Asks the AI for data in a given shape, and never returns anything else. */
export async function generate<T>({
  provider,
  meter,
  request,
  schema,
  check,
  retries,
}: Options<T>) {
  let user = request.user;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const most = costUsd(provider.price, mostTokens(request.system + user), request.maxTokens);
    const call = await meter.start(request.purpose, provider.model, most);
    let answer;
    try {
      answer = await provider.complete({ ...request, user });
    } catch (error) {
      await meter.finish(call, {
        error: error instanceof AiError ? error.message : "unexpected error",
      });
      throw error;
    }
    const parsed = schema.safeParse(parseJson(answer.text));
    const wrong = parsed.success ? check?.(parsed.data) : "it did not match the JSON format";
    await meter.finish(call, {
      cost: costUsd(provider.price, answer.inputTokens, answer.outputTokens),
      input: answer.inputTokens,
      output: answer.outputTokens,
      error: wrong,
    });
    if (parsed.success && !wrong) return parsed.data;
    user = `${request.user}\n\nYour last answer was refused because ${wrong}. Answer again.`;
  }
  throw new AiError("the AI’s answer failed the checks", false);
}
