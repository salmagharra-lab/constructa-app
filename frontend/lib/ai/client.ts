import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** The only place that creates an Anthropic client. The key never leaves the server. */
export function anthropicClient(apiKey: string) {
  return new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
}
