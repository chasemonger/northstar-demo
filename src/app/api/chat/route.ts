// POST /api/chat — receives the transcript + conversation state from the browser,
// asks the responder for Nova's next reply, and returns the reply + updated state.
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getResponder } from "@/lib/responder";
import { handleSmsKeyword, markEngaged } from "@/lib/responder/sms-keywords";
import { ESCALATION_REASONS, type ChatMessage, type ConversationState } from "@/lib/responder/types";

// Guardrails: keep requests small and conversations short (also caps Claude cost per conversation).
const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 1000;

function badRequest(error: string) {
  return Response.json({ error }, { status: 400 });
}

function isValidMessage(value: unknown): value is ChatMessage {
  const m = value as ChatMessage;
  return (
    typeof m === "object" &&
    m !== null &&
    (m.role === "member" || m.role === "nova") &&
    typeof m.text === "string" &&
    m.text.length <= MAX_MESSAGE_LENGTH
  );
}

// Checks the shape only. The values still come from the browser — see README "Known tradeoffs".
function isValidState(value: unknown): value is ConversationState {
  const s = value as ConversationState;
  return (
    typeof s === "object" &&
    s !== null &&
    ["active", "resolved", "escalated"].includes(s.status) &&
    (s.verifiedMemberId === null || typeof s.verifiedMemberId === "string") &&
    typeof s.failedVerifications === "number" &&
    (s.verificationDeclined === undefined || typeof s.verificationDeclined === "boolean") &&
    (s.pendingEscalation == null ||
      (ESCALATION_REASONS.includes(s.pendingEscalation.reason) &&
        typeof s.pendingEscalation.summary === "string" &&
        s.pendingEscalation.summary.length <= MAX_MESSAGE_LENGTH &&
        typeof s.pendingEscalation.asks === "number")) &&
    (s.outreach == null || (typeof s.outreach.memberId === "string" && typeof s.outreach.outcome === "string"))
  );
}

export async function POST(request: Request) {
  let body: { messages?: unknown; state?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest("Request body must be JSON.");
  }

  const { messages, state } = body;

  if (!Array.isArray(messages) || messages.length === 0 || !messages.every(isValidMessage)) {
    return badRequest(`Messages must be a non-empty list of messages up to ${MAX_MESSAGE_LENGTH} characters.`);
  }
  if (messages.length > MAX_MESSAGES) {
    return badRequest("This conversation has reached its length limit. Please start over.");
  }
  const lastMessage = messages[messages.length - 1];
  if (lastMessage.role !== "member" || lastMessage.text.trim() === "") {
    return badRequest("The last message must be a non-empty member message.");
  }
  if (!isValidState(state)) {
    return badRequest("Invalid conversation state.");
  }
  if (state.status !== "active") {
    return badRequest("This conversation has ended. Please start over.");
  }

  // STOP/HELP on an outreach text get a fixed reply from code. This runs before the rate
  // limit on purpose: an opt-out must always be honored, even from a throttled IP.
  const keywordReply = handleSmsKeyword(lastMessage.text, state);
  if (keywordReply) return Response.json(keywordReply);

  const rateLimit = checkRateLimit(getClientIp(request));
  if (rateLimit === "hard_limited") {
    return Response.json({ error: "Too many messages. Please wait a few minutes and try again." }, { status: 429 });
  }

  try {
    const result = await getResponder({ rateLimited: rateLimit === "soft_limited" }).respond(messages, markEngaged(state));
    return Response.json(result);
  } catch (error) {
    console.error("Responder failed:", error);
    return Response.json({ error: "Nova couldn't respond. Please try again." }, { status: 500 });
  }
}
