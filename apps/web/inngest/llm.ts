import { NonRetriableError } from "inngest";
import { createFallbackClient } from "../lib/agent/fallback";
import { createGroqClient } from "../lib/agent/groq";
import type { LlmClient } from "../lib/agent/llm";

/** A fixed address: a base URL from the environment could send a key anywhere. */
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * The language model for agent steps. Without a key the step fails with a
 * clear message instead of silently doing nothing.
 *
 * The Gemini fallback is off unless LLM_FALLBACK=gemini and a key are both set:
 * on Google's free tier, prompts may be used to improve its products.
 */
export function getLlmClient(): LlmClient {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new NonRetriableError("No language model is configured yet");
  const model = process.env.GROQ_MODEL?.trim();
  const primary = createGroqClient({ apiKey, ...(model ? { model } : {}) });

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (process.env.LLM_FALLBACK?.trim() !== "gemini" || !geminiKey) return primary;

  // Gemini speaks the same chat API, so the same adapter is used.
  const fallback = createGroqClient({
    apiKey: geminiKey,
    baseUrl: GEMINI_BASE_URL,
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
  });
  return createFallbackClient({ primary, fallback });
}
