/**
 * AI settings, server-only (never add the NEXT_PUBLIC_ prefix). The AI is off unless
 * AI_ENABLED is "true" and there is an API key.
 */
export type AiConfig = { enabled: false } | { enabled: true; apiKey: string; model: string };

export const DEFAULT_AI_MODEL = "claude-opus-5-6";

export function readAiConfig(env: Record<string, string | undefined>): AiConfig {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (env.AI_ENABLED?.trim().toLowerCase() !== "true" || !apiKey) return { enabled: false };
  return { enabled: true, apiKey, model: env.AI_MODEL?.trim() || DEFAULT_AI_MODEL };
}
