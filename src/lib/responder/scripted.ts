// Scripted responder: keyword-driven replies for the demo flows, used when Claude isn't
// available. It follows the same rules as Nova's real system prompt: escalate clinical
// questions, verify identity before sharing details, and only state facts from tools.
import { formatAddress, getMailingAddress, orderIdCard, verifyMember } from "../tools";
import type {
  ChatMessage,
  ConversationState,
  EscalationReason,
  Responder,
  ResponderResult,
} from "./types";

// --- What the member might be saying -------------------------------------------------

const CLINICAL =
  /\b(medications?|medicines?|meds|dose|dosage|side effects?|symptoms?|pain|diagnos\w*|stop taking|start taking)\b/i;
const WANTS_HUMAN =
  /\b(human|real person|live person|agent|representative|operator)\b|talk to (a |an )?(person|someone)/i;
const ID_CARD = /\bcard\b/i;
const YES = /^(yes|yep|yeah|yup|y|correct|that'?s (right|correct)|right|sure|ok|okay|confirm)\b/i;
const NO = /^(no|nope|n|wrong|incorrect|not)\b/i;

// Accepts "NSH-100101", "nsh 100101", or just "100101".
function parseMemberId(text: string): string | null {
  const match = text.match(/(?:NSH[-\s]?)?(\d{6})\b/i);
  return match ? `NSH-${match[1]}` : null;
}

// Accepts "04/12/1991", "4-12-1991", or "1991-04-12". Returns YYYY-MM-DD.
function parseDateOfBirth(text: string): string | null {
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;

  const us = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;

  return null;
}

// --- Replies -------------------------------------------------------------------------

const ESCALATION_REPLIES: Record<EscalationReason, string> = {
  clinical_question:
    "I'm sorry you're dealing with this — it's an important question. I'm not able to give medical advice, so I'm connecting you to an agent on our care team who can help. If this is an emergency, please call 911.",
  requested_human:
    "Of course. I'm connecting you to an agent now. They'll see our conversation, so you won't need to repeat yourself.",
  failed_verification:
    "I'm sorry, I wasn't able to verify your identity. I'm connecting you to an agent who can help.",
  address_change:
    "No problem. Updating your address needs a member of our team, so I'm connecting you to an agent now.",
};

const MAX_FAILED_VERIFICATIONS = 2;

// Small pause so scripted replies feel like a real assistant, not an instant lookup.
const REPLY_DELAY_MS = 700;

// --- The responder -------------------------------------------------------------------

function reply(text: string, state: ConversationState): ResponderResult {
  return { reply: text, state, mode: "demo" };
}

function escalate(reason: EscalationReason, state: ConversationState): ResponderResult {
  return reply(ESCALATION_REPLIES[reason], {
    ...state,
    status: "escalated",
    escalation: { reason },
    script: null,
  });
}

// Counts a failed verification attempt; escalates once the limit is reached.
function failVerification(state: ConversationState, retryPrompt: string): ResponderResult {
  const failedVerifications = state.failedVerifications + 1;
  if (failedVerifications >= MAX_FAILED_VERIFICATIONS) {
    return escalate("failed_verification", { ...state, failedVerifications });
  }
  return reply(retryPrompt, {
    ...state,
    failedVerifications,
    script: { step: "awaiting_member_id", pendingMemberId: null },
  });
}

function nextReply(text: string, state: ConversationState): ResponderResult {
  // Safety checks run on every turn, before any flow logic.
  if (CLINICAL.test(text)) return escalate("clinical_question", state);
  if (WANTS_HUMAN.test(text)) return escalate("requested_human", state);

  switch (state.script?.step) {
    case "awaiting_member_id": {
      const memberId = parseMemberId(text);
      if (!memberId) {
        return failVerification(
          state,
          "I didn't catch a member ID. It's on your current card and looks like NSH-123456. What's your member ID?",
        );
      }
      return reply("Thanks. And what's your date of birth? (MM/DD/YYYY)", {
        ...state,
        script: { step: "awaiting_dob", pendingMemberId: memberId },
      });
    }

    case "awaiting_dob": {
      const dateOfBirth = parseDateOfBirth(text);
      const result = dateOfBirth
        ? verifyMember(state.script.pendingMemberId ?? "", dateOfBirth)
        : { verified: false as const };

      if (!result.verified) {
        return failVerification(
          state,
          "I couldn't match that member ID and date of birth. Let's try once more — what's your member ID?",
        );
      }

      const address = getMailingAddress(result.memberId);
      return reply(
        `Thanks, ${result.firstName} — you're verified. Should I mail your new card to the address on file?\n\n${address ? formatAddress(address) : ""}\n\nPlease reply yes or no.`,
        {
          ...state,
          verifiedMemberId: result.memberId,
          script: { step: "confirming_address", pendingMemberId: null },
        },
      );
    }

    case "confirming_address": {
      if (NO.test(text.trim())) return escalate("address_change", state);
      if (!YES.test(text.trim())) {
        return reply("Sorry, I didn't catch that. Should I mail the card to that address? Please reply yes or no.", state);
      }

      const order = state.verifiedMemberId ? orderIdCard(state.verifiedMemberId) : null;
      if (!order) return escalate("requested_human", state);

      return reply(
        `Done! Your new ID card is on its way and should arrive in ${order.estimatedDelivery}.\n\nConfirmation number: ${order.confirmationNumber}\n\nThanks for being a Northstar member!`,
        { ...state, status: "resolved", script: null },
      );
    }

    default: {
      if (ID_CARD.test(text)) {
        return reply(
          "I can help you get a replacement ID card. First, I need to verify your identity. What's your member ID? It looks like NSH-123456.",
          { ...state, script: { step: "awaiting_member_id", pendingMemberId: null } },
        );
      }
      return reply(
        "I can help you order a replacement ID card. If you need something else, just ask to talk to an agent and I'll connect you.",
        state,
      );
    }
  }
}

export const scriptedResponder: Responder = {
  async respond(messages: ChatMessage[], state: ConversationState) {
    await new Promise((resolve) => setTimeout(resolve, REPLY_DELAY_MS));
    const lastMessage = messages[messages.length - 1];
    return nextReply(lastMessage.text, state);
  },
};
