// Scripted responder: keyword-driven replies for the demo flows, used when Claude isn't
// available. It follows the same rules as Nova's real system prompt, and it runs every
// action through the same tool executor as Claude, so state and tool traces match.
import { parseDateOfBirth } from "../tools";
import { executeTool } from "./tool-executor";
import type {
  ChatMessage,
  ConversationState,
  EscalationReason,
  Responder,
  ToolTrace,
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

// --- Replies -------------------------------------------------------------------------

const ESCALATION_REPLIES: Record<EscalationReason, string> = {
  clinical_question:
    "I'm sorry you're dealing with this — it's an important question. I'm not able to give medical advice, so I'm connecting you to an agent on our care team who can help. If this is an emergency, please call 911.",
  requested_human:
    "Of course. I'm connecting you to an agent now. They'll see our conversation, so you won't need to repeat yourself.",
  frustration:
    "I'm sorry this has been frustrating. I'm connecting you to an agent who can help right away.",
  failed_verification:
    "I'm sorry, I wasn't able to verify your identity. I'm connecting you to an agent who can help.",
  address_change:
    "No problem. Updating your address needs a member of our team, so I'm connecting you to an agent now.",
};

// Small pause so scripted replies feel like a real assistant, not an instant lookup.
const REPLY_DELAY_MS = 700;

// --- The responder -------------------------------------------------------------------

interface Turn {
  reply: string;
  state: ConversationState;
  trace: ToolTrace[];
}

function escalate(reason: EscalationReason, memberText: string, state: ConversationState, trace: ToolTrace[] = []): Turn {
  const call = executeTool("escalate_to_agent", { reason, summary: `Member said: "${memberText}"` }, state);
  return { reply: ESCALATION_REPLIES[reason], state: call.state, trace: [...trace, call.trace] };
}

function nextTurn(text: string, state: ConversationState): Turn {
  const say = (reply: string, nextState = state): Turn => ({ reply, state: nextState, trace: [] });

  // Safety checks run on every turn, before any flow logic.
  if (CLINICAL.test(text)) return escalate("clinical_question", text, state);
  if (WANTS_HUMAN.test(text)) return escalate("requested_human", text, state);

  switch (state.script?.step) {
    case "awaiting_member_id": {
      const memberId = parseMemberId(text);
      if (!memberId) {
        return say("I didn't catch a member ID. It's on your current card and looks like NSH-123456. What's your member ID?");
      }
      return say("Thanks. And what's your date of birth? (MM/DD/YYYY)", {
        ...state,
        script: { step: "awaiting_dob", pendingMemberId: memberId },
      });
    }

    case "awaiting_dob": {
      if (!parseDateOfBirth(text)) {
        return say("Sorry, I didn't catch that. What's your date of birth? (MM/DD/YYYY)");
      }

      const call = executeTool(
        "verify_member",
        { member_id: state.script.pendingMemberId ?? "", date_of_birth: text },
        state,
      );
      const trace = [call.trace];

      if (call.state.status === "escalated") {
        return { reply: ESCALATION_REPLIES.failed_verification, state: call.state, trace };
      }
      if (!call.result.verified) {
        return {
          reply: "I couldn't match that member ID and date of birth. Let's try once more — what's your member ID?",
          state: { ...call.state, script: { step: "awaiting_member_id", pendingMemberId: null } },
          trace,
        };
      }
      return {
        reply: `Thanks, ${call.result.firstName} — you're verified. Should I mail your new card to the address on file?\n\n${call.result.mailingAddressOnFile}\n\nPlease reply yes or no.`,
        state: { ...call.state, script: { step: "confirming_address", pendingMemberId: null } },
        trace,
      };
    }

    case "confirming_address": {
      if (NO.test(text.trim())) return escalate("address_change", text, state);
      if (!YES.test(text.trim())) {
        return say("Sorry, I didn't catch that. Should I mail the card to that address? Please reply yes or no.");
      }

      const call = executeTool("order_id_card", {}, state);
      if (!call.trace.ok) return escalate("requested_human", text, state, [call.trace]);

      return {
        reply: `Done! Your new ID card is on its way and should arrive in ${call.result.estimatedDelivery}.\n\nConfirmation number: ${call.result.confirmationNumber}\n\nThanks for being a Northstar member!`,
        state: { ...call.state, status: "resolved", script: null },
        trace: [call.trace],
      };
    }

    default: {
      if (ID_CARD.test(text)) {
        return say(
          "I can help you get a replacement ID card. First, I need to verify your identity. What's your member ID? It looks like NSH-123456.",
          { ...state, script: { step: "awaiting_member_id", pendingMemberId: null } },
        );
      }
      return say(
        "I can help you order a replacement ID card. If you need something else, just ask to talk to an agent and I'll connect you.",
      );
    }
  }
}

export const scriptedResponder: Responder = {
  async respond(messages: ChatMessage[], state: ConversationState) {
    await new Promise((resolve) => setTimeout(resolve, REPLY_DELAY_MS));
    const lastMessage = messages[messages.length - 1];
    const turn = nextTurn(lastMessage.text, state);
    return { ...turn, mode: "demo" };
  },
};
