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
  | "failed_verification"
  | "address_change";

// Only the scripted responder uses this; a Claude responder reads the transcript instead.
export type ScriptStep = "awaiting_member_id" | "awaiting_dob" | "confirming_address";

export interface ScriptState {
  step: ScriptStep;
  pendingMemberId: string | null; // member ID given, not yet verified
}

// Everything the server needs to remember between turns. The server is stateless,
// so the browser sends this with every request and gets back the updated version.
// (See README "Known tradeoffs" — a real deployment would keep this server-side.)
export interface ConversationState {
  status: ConversationStatus;
  verifiedMemberId: string | null;
  failedVerifications: number;
  escalation: { reason: EscalationReason } | null;
  script: ScriptState | null;
}

export type ResponderMode = "demo" | "live";

export interface ResponderResult {
  reply: string;
  state: ConversationState;
  mode: ResponderMode; // "demo" = scripted replies; shown as a subtle indicator in the UI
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
};

export const NOVA_GREETING =
  "Hi, I'm Nova, Northstar Health Plan's virtual assistant. How can I help you today?";
