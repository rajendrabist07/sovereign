import { isLlmProviderError, type LlmClient } from "./llm";

/**
 * Uses the fallback only when the primary fails on the first call. The provider
 * that answers first is kept for the whole step: a tool conversation cannot move
 * between providers. Make one client per step attempt.
 */
export function createFallbackClient(options: { primary: LlmClient; fallback: LlmClient }): LlmClient {
  let active: LlmClient | null = null;
  return {
    async complete(request) {
      if (active) return active.complete(request);
      try {
        const response = await options.primary.complete(request);
        active = options.primary;
        return response;
      } catch (error) {
        // A bad key or a missing model is a setup mistake: show it.
        if (!isLlmProviderError(error) || !(error.retryable || error.tryFallback)) throw error;
        try {
          const response = await options.fallback.complete(request);
          active = options.fallback;
          return response;
        } catch (fallbackError) {
          console.error("[llm] fallback failed", fallbackError);
          throw error;
        }
      }
    }
  };
}
