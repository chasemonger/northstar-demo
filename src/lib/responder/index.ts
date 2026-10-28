// The one place that decides which responder generates Nova's replies:
//   - no API key       → scripted (demo mode)
//   - over rate limit  → scripted (demo mode), so a busy public link costs nothing
//   - otherwise        → Claude, falling back to scripted on ANY error,
//                        so a live demo never dies on stage
// Each reply's `mode` reflects who actually wrote it, so the UI indicator stays accurate.
import { claudeResponder } from "./claude";
import { scriptedResponder } from "./scripted";
import type { FallbackReason, Responder } from "./types";

function scriptedBecause(fallbackReason: FallbackReason): Responder {
  return {
    async respond(messages, state) {
      const result = await scriptedResponder.respond(messages, state);
      return { ...result, fallbackReason };
    },
  };
}

export function getResponder(options: { rateLimited?: boolean } = {}): Responder {
  if (!process.env.ANTHROPIC_API_KEY) return scriptedBecause("no_api_key");
  if (options.rateLimited) return scriptedBecause("rate_limited");

  return {
    async respond(messages, state) {
      try {
        return await claudeResponder.respond(messages, state);
      } catch (error) {
        // Log the reason for us; the member just gets a scripted reply.
        console.error("Claude responder failed, using scripted fallback:", error instanceof Error ? error.message : error);
        return scriptedBecause("api_error").respond(messages, state);
      }
    },
  };
}
