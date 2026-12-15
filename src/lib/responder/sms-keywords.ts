// STOP and HELP replies for outreach texts. These run in code BEFORE any responder,
// so they behave the same in live and demo mode and never depend on the AI.
import { plans } from "../data";
import { advanceOutcome, parseSmsKeyword } from "../outreach";
import type { ConversationState, ResponderResult } from "./types";

const MEMBER_SERVICES = plans[0].idCard.memberServicesPhone; // same number on every plan

const STOP_REPLY =
  "You're unsubscribed from Northstar Health Plan text messages and won't receive any more texts from us.";

const HELP_REPLY = `Northstar Health Plan: reminders about your health plan benefits. For help, call Member Services at ${MEMBER_SERVICES}. Reply STOP to opt out.`;

// Returns the fixed reply if the member texted a keyword, or null to let Nova answer.
export function handleSmsKeyword(text: string, state: ConversationState): ResponderResult | null {
  if (!state.outreach) return null;
  const keyword = parseSmsKeyword(text);

  if (keyword === "stop") {
    return {
      reply: STOP_REPLY,
      // Conversation ends: the API rejects any further messages, so nothing else is sent.
      state: {
        ...state,
        status: "resolved",
        script: null,
        pendingEscalation: null,
        outreach: { ...state.outreach, outcome: advanceOutcome(state.outreach.outcome, "opted_out") },
      },
      mode: "rule",
      trace: [{ tool: "sms_keyword", input: { keyword: "STOP" }, summary: "Opted out — handled in code, AI not called", ok: true }],
    };
  }

  if (keyword === "help") {
    return {
      reply: HELP_REPLY,
      state, // HELP doesn't change anything; the member can keep replying
      mode: "rule",
      trace: [{ tool: "sms_keyword", input: { keyword: "HELP" }, summary: "Help info sent — handled in code, AI not called", ok: true }],
    };
  }

  return null;
}

// Any other reply means the member engaged with the outreach.
export function markEngaged(state: ConversationState): ConversationState {
  if (!state.outreach) return state;
  return { ...state, outreach: { ...state.outreach, outcome: advanceOutcome(state.outreach.outcome, "engaged") } };
}
