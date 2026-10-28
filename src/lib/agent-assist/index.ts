// Suggested replies for the agent: Claude when available, scripted otherwise.
// Same fallback rules as Nova (see lib/responder/index.ts).
import { claudeSuggestions } from "./claude";
import { scriptedSuggestions } from "./scripted";
import { buildSnapshot } from "./snapshot";
import { AGENT_NAME, type SuggestionRequest, type SuggestionResult } from "./types";

export async function getSuggestions(
  request: SuggestionRequest,
  options: { rateLimited?: boolean } = {},
): Promise<SuggestionResult> {
  // Built on the server from /data — the browser's own snapshot is never trusted.
  const snapshot = request.verifiedMemberId ? buildSnapshot(request.verifiedMemberId) : null;
  const scripted = (fallbackReason: SuggestionResult["fallbackReason"]): SuggestionResult => ({
    suggestions: scriptedSuggestions(request.reason, snapshot, AGENT_NAME),
    mode: "demo",
    fallbackReason,
  });

  if (!process.env.ANTHROPIC_API_KEY) return scripted("no_api_key");
  if (options.rateLimited) return scripted("rate_limited");

  try {
    const suggestions = await claudeSuggestions(request, snapshot, AGENT_NAME);
    return { suggestions, mode: "live" };
  } catch (error) {
    console.error("Suggestions failed, using scripted fallback:", error instanceof Error ? error.message : error);
    return scripted("api_error");
  }
}
