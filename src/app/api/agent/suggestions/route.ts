// POST /api/agent/suggestions — 2–3 suggested replies for the human agent.
// Claude when available, scripted otherwise; shares the chat route's per-IP rate limit.
import { getSuggestions } from "@/lib/agent-assist";
import type { SuggestionRequest } from "@/lib/agent-assist/types";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ESCALATION_REASONS, VERIFICATION_STATUSES } from "@/lib/responder/types";

const MAX_MESSAGES = 60;
const MAX_MESSAGE_LENGTH = 1000;

function isValidRequest(body: unknown): body is SuggestionRequest {
  const r = body as SuggestionRequest;
  return (
    typeof r === "object" &&
    r !== null &&
    ESCALATION_REASONS.includes(r.reason) &&
    typeof r.summary === "string" &&
    r.summary.length <= MAX_MESSAGE_LENGTH &&
    (r.verifiedMemberId === null || typeof r.verifiedMemberId === "string") &&
    VERIFICATION_STATUSES.includes(r.verification) &&
    Array.isArray(r.transcript) &&
    r.transcript.length <= MAX_MESSAGES &&
    r.transcript.every(
      (m) =>
        ["member", "nova", "agent"].includes(m?.role) &&
        typeof m.text === "string" &&
        m.text.length <= MAX_MESSAGE_LENGTH,
    )
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  if (!isValidRequest(body)) {
    return Response.json({ error: "Invalid suggestion request." }, { status: 400 });
  }

  const rateLimit = checkRateLimit(getClientIp(request));
  if (rateLimit === "hard_limited") {
    return Response.json({ error: "Too many requests. Please wait a few minutes." }, { status: 429 });
  }

  const result = await getSuggestions(body, { rateLimited: rateLimit === "soft_limited" });
  return Response.json(result);
}
