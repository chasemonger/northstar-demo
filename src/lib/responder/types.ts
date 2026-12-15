// The contract between the chat UI, the API route, and whatever generates Nova's replies.
// The UI and route only know about these types — never about a specific responder —
// so the scripted responder can be swapped for a Claude responder without touching them.

export type ChatRole = "member" | "nova";

export interface ChatMessage {
  role: ChatRole;
  text: string;
}

export type ConversationStatus = "active" | "resolved" | "escalated";

export type EscalationReason =
  | "clinical_question"
  | "requested_human"
  | "frustration"
  | "failed_verification"
  | "address_change";

export const ESCALATION_REASONS: EscalationReason[] = [
  "clinical_question",
  "requested_human",
  "frustration",
  "failed_verification",
  "address_change",
];

export const ESCALATION_LABELS: Record<EscalationReason, string> = {
  clinical_question: "Clinical question",
  requested_human: "Asked for a human",
  frustration: "Member frustrated",
  failed_verification: "Couldn't verify identity",
  address_change: "Address change",
};

export const MAX_FAILED_VERIFICATIONS = 2;
export const MAX_VERIFICATION_ASKS = 2; // before a handoff, Nova asks at most this many times, then hands off anyway

// A handoff that's waiting for the member to verify (see the gate in tool-executor.ts).
export interface PendingEscalation {
  reason: EscalationReason;
  summary: string;
  asks: number; // how many times the handoff has been held to ask for verification
}

// Only the scripted responder uses this; a Claude responder reads the transcript instead.
export type ScriptStep =
  | "awaiting_member_id"
  | "awaiting_dob"
  | "confirming_address"
  | "outreach_awaiting_dob" // outreach: we know who we texted, so only the date of birth is needed
  | "outreach_follow_up"; // outreach: providers shown, answering follow-ups

export interface ScriptState {
  step: ScriptStep;
  pendingMemberId: string | null; // member ID given, not yet verified
}

// What happened with a proactive outreach text, furthest stage reached.
// The dashboard reports these. "escalated" and "opted_out" replace any earlier outcome.
export type OutreachOutcome = "no_response" | "engaged" | "providers_shown" | "escalated" | "opted_out";

export const OUTREACH_OUTCOME_LABELS: Record<OutreachOutcome, string> = {
  no_response: "No response yet",
  engaged: "Engaged",
  providers_shown: "Providers shown",
  escalated: "Escalated to agent",
  opted_out: "Opted out",
};

// Set only on conversations Nova started with an outreach text.
export interface OutreachState {
  campaignId: string;
  memberId: string; // who the text was sent to
  outcome: OutreachOutcome;
}

// Everything the server needs to remember between turns. The server is stateless,
// so the browser sends this with every request and gets back the updated version.
// (See README "Known tradeoffs" — a real deployment would keep this server-side.)
export interface ConversationState {
  status: ConversationStatus;
  verifiedMemberId: string | null;
  failedVerifications: number;
  escalation: { reason: EscalationReason; summary: string } | null;
  script: ScriptState | null;
  pendingEscalation?: PendingEscalation | null; // optional, like outreach, so older saved conversations still load
  verificationDeclined?: boolean; // handed off unverified because the member wouldn't or couldn't verify
  outreach?: OutreachState | null; // optional so conversations saved before outreach existed still load
}

// What the agent needs to know about the member's identity at handoff.
export type VerificationStatus = "verified" | "declined" | "failed" | "not_verified";

export const VERIFICATION_STATUSES: VerificationStatus[] = ["verified", "declined", "failed", "not_verified"];

export function verificationStatus(state: ConversationState): VerificationStatus {
  if (state.verifiedMemberId) return "verified";
  if (state.failedVerifications >= MAX_FAILED_VERIFICATIONS) return "failed";
  if (state.verificationDeclined) return "declined";
  return "not_verified"; // handed off right away (emergency or frustration)
}

// "live" = Claude, "demo" = scripted, "rule" = a fixed reply from code with no AI or script (STOP/HELP texts).
export type ResponderMode = "demo" | "live" | "rule";

// Why a reply came from the scripted responder instead of Claude.
export type FallbackReason = "no_api_key" | "rate_limited" | "api_error";

// One tool call, as shown in the "Behind the scenes" panel. Inputs are already
// masked (no date of birth) because this is sent to the browser and shown on screen.
export interface ToolTrace {
  tool: string;
  input: Record<string, string>;
  summary: string;
  ok: boolean;
}

export interface ResponderResult {
  reply: string;
  state: ConversationState;
  mode: ResponderMode; // who wrote this reply
  trace: ToolTrace[]; // tool calls made while producing this reply
  fallbackReason?: FallbackReason;
}

export interface Responder {
  // `messages` is the full transcript; the last message is the member's new one.
  respond(messages: ChatMessage[], state: ConversationState): Promise<ResponderResult>;
}

export const INITIAL_STATE: ConversationState = {
  status: "active",
  verifiedMemberId: null,
  failedVerifications: 0,
  escalation: null,
  script: null,
  pendingEscalation: null,
  verificationDeclined: false,
  outreach: null,
};

export const NOVA_GREETING =
  "Hi, I'm Nova, Northstar Health Plan's virtual assistant. How can I help you today?";
