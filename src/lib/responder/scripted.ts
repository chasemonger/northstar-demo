// Scripted responder: keyword-driven replies for the demo flows, used when Claude isn't
// available. It follows the same rules as Nova's real system prompt, and it runs every
// action through the same tool executor as Claude, so state and tool traces match.
import { CARE_GAP_CAMPAIGN } from "../outreach";
import { findMember, findPlan, getCareGapDetails, parseDateOfBirth } from "../tools";
import { soundsLikeDecline, soundsLikeEmergency } from "./signals";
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
  /\b(medications?|medicines?|meds|dose|dosage|side effects?|symptoms?|pain|painful|hurts?|risks?|prep|diagnos\w*|stop taking|start taking)\b/i;
const FRUSTRATED =
  /\b(frustrat\w*|ridiculous|annoy\w*|angry|upset|fed up|sick of|terrible|awful|worst|useless|unacceptable|furious)\b/i;
const WANTS_HUMAN =
  /\b(human|real person|live person|agent|representative|operator)\b|\b(talk to|speak to|speak with|get me|want|need) (a |an )?(person|someone)\b/i;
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

const EMERGENCY_REPLY =
  "If this could be an emergency, please call 911 right away. I can't give medical advice, but I'm connecting you to an agent now. They'll see our conversation.";
const NO_ADVICE = "I can't give medical advice, but the agent can help you get to someone who can. If this is an emergency, please call 911.";

// Asked before a handoff when the member isn't verified yet.
function askToVerify(reason: EscalationReason, isOutreach: boolean): string {
  const opening =
    reason === "clinical_question"
      ? "I'm sorry you're dealing with this. I'm not able to give medical advice, but an agent can help. If this is an emergency, please call 911."
      : "Of course, I can get you to an agent.";
  const details = isOutreach ? "date of birth (MM/DD/YYYY)" : "member ID (it looks like NSH-123456) and date of birth";
  return `${opening}\n\nFirst, what's your ${details}, so the agent has your information ready? If you don't have it, just say so.`;
}

// After asking to verify, Nova has already apologized, so the handoff message is shorter.
function connectingReply(reason: EscalationReason): string {
  const connecting = "I'm connecting you to an agent now. They'll see our conversation, so you won't need to repeat yourself.";
  return reason === "clinical_question" ? `${connecting} If this is an emergency, please call 911.` : connecting;
}

// Small pause so scripted replies feel like a real assistant, not an instant lookup.
const REPLY_DELAY_MS = 700;

// --- The responder -------------------------------------------------------------------

interface Turn {
  reply: string;
  state: ConversationState;
  trace: ToolTrace[];
}

// Asks the executor to hand off. It decides whether that happens now or waits for
// verification, exactly as it does for Claude.
function escalate(
  reason: EscalationReason,
  memberText: string,
  state: ConversationState,
  options: { trace?: ToolTrace[]; declined?: boolean; emergency?: boolean; askAgain?: string } = {},
): Turn {
  const { trace = [], declined = false, emergency = false, askAgain } = options;
  const call = executeTool(
    "escalate_to_agent",
    { reason, summary: `Member said: "${memberText}"`, possible_emergency: emergency, member_declined_verification: declined },
    state,
    { memberText, askedEarlier: !!state.pendingEscalation },
  );
  const allTrace = [...trace, call.trace];

  // On hold: ask the member to verify (or use the details if they already gave them).
  const pending = call.state.pendingEscalation;
  if (pending) {
    const isOutreach = !!state.outreach;
    const memberId = parseMemberId(memberText);
    if (parseDateOfBirth(memberText) && (isOutreach || memberId)) {
      return verifyForHandoff(memberId ?? "", memberText, call.state, allTrace);
    }
    const script = call.state.script ?? { step: isOutreach ? "outreach_awaiting_dob" : "awaiting_member_id", pendingMemberId: null };
    return { reply: askAgain ?? askToVerify(pending.reason, isOutreach), state: { ...call.state, script }, trace: allTrace };
  }

  if (emergency) return { reply: EMERGENCY_REPLY, state: call.state, trace: allTrace };
  const finalReason = call.state.escalation?.reason ?? reason;
  if (reason === "frustration") {
    const clinical = finalReason === "clinical_question" || CLINICAL.test(memberText);
    return { reply: `${ESCALATION_REPLIES.frustration}${clinical ? ` ${NO_ADVICE}` : ""}`, state: call.state, trace: allTrace };
  }
  const reply = call.state.verificationDeclined ? `That's no problem. ${connectingReply(finalReason)}` : ESCALATION_REPLIES[finalReason];
  return { reply, state: call.state, trace: allTrace };
}

// Verifies a member whose handoff is on hold. On success, or on the 2nd failure, the
// executor completes the handoff itself.
function verifyForHandoff(memberId: string, dateOfBirth: string, state: ConversationState, trace: ToolTrace[] = []): Turn {
  const call = executeTool("verify_member", { member_id: memberId, date_of_birth: dateOfBirth }, state);
  const allTrace = [...trace, call.trace];
  const reason = call.state.escalation?.reason;

  if (call.result.verified && reason) {
    return { reply: `Thanks, ${call.result.firstName}, you're verified. ${connectingReply(reason)}`, state: call.state, trace: allTrace };
  }
  if (reason) return { reply: failedReply(reason), state: call.state, trace: allTrace };

  return {
    reply: state.outreach
      ? "I couldn't match that date of birth. Please try once more (MM/DD/YYYY)."
      : "I couldn't match that member ID and date of birth. Let's try once more. What's your member ID?",
    state: { ...call.state, script: { step: state.outreach ? "outreach_awaiting_dob" : "awaiting_member_id", pendingMemberId: null } },
    trace: allTrace,
  };
}

function failedReply(reason: EscalationReason): string {
  return `${ESCALATION_REPLIES.failed_verification}${reason === "clinical_question" ? ` ${NO_ADVICE}` : ""}`;
}

// --- Outreach (Nova texted first) ----------------------------------------------------

// After verification: explain the care gap, then list nearby clinics for both covered options.
function outreachDetails(state: ConversationState, trace: ToolTrace[]): Turn {
  const member = state.verifiedMemberId ? findMember(state.verifiedMemberId) : undefined;
  const gap = member && getCareGapDetails(member.memberId);
  if (!member || !gap) return escalate("requested_human", "Outreach details unavailable", state, { trace });

  let nextState = state;
  const allTrace = [...trace];
  const clinics: string[] = [];
  for (const { specialty, count } of CARE_GAP_CAMPAIGN.providerMix) {
    const call = executeTool("find_providers", { specialty, zip: gap.homeZip }, nextState);
    nextState = call.state;
    allTrace.push(call.trace);
    const found = (call.result.providers as { name: string; clinic: string; specialty: string; distanceMiles: number; phone: string }[] | undefined) ?? [];
    for (const p of found.slice(0, count)) {
      clinics.push(`${clinics.length + 1}. ${p.clinic} (${p.specialty}) — ${p.name}, ${p.distanceMiles} mi, ${p.phone}`);
    }
  }

  const options = gap.coveredOptions.map((o) => `• ${o.name} — ${o.detail}`).join("\n");
  const clinicList =
    clinics.length > 0
      ? `Here are ${clinics.length} in-network clinics near you:\n\n${clinics.join("\n")}`
      : "I couldn't find in-network clinics near you right now. Reply AGENT and I'll connect you to someone who can help.";

  return {
    reply: `Thanks, ${member.firstName} — you're verified. Our records show you're due for a ${gap.screening.toLowerCase()}, and your plan covers it at ${gap.costOnYourPlan}.\n\nThere are two covered ways to get it done:\n${options}\n\nYour doctor can help you decide which one is right for you. ${clinicList}`,
    state: { ...nextState, script: { step: "outreach_follow_up", pendingMemberId: null } },
    trace: allTrace,
  };
}

function outreachVerify(text: string, state: ConversationState): Turn {
  // Claude may have verified the member before a fallback; don't ask again.
  if (state.verifiedMemberId) return outreachDetails(state, []);

  if (!parseDateOfBirth(text)) {
    const reply = "To keep your information private, I need your date of birth (MM/DD/YYYY) before I can share details. Reply STOP to opt out.";
    return { reply, state, trace: [] };
  }
  if (state.pendingEscalation) return verifyForHandoff("", text, state);

  // The executor checks the date of birth against the member we texted.
  const call = executeTool("verify_member", { date_of_birth: text }, state);
  if (call.state.status === "escalated") {
    return { reply: ESCALATION_REPLIES.failed_verification, state: call.state, trace: [call.trace] };
  }
  if (!call.result.verified) {
    return { reply: "I couldn't match that date of birth. Please try once more (MM/DD/YYYY).", state: call.state, trace: [call.trace] };
  }
  return outreachDetails(call.state, [call.trace]);
}

function outreachFollowUp(state: ConversationState): Turn {
  const member = state.verifiedMemberId ? findMember(state.verifiedMemberId) : undefined;
  const nurseLine = member ? findPlan(member.planId)?.idCard.nurseLinePhone : undefined;
  return {
    reply: `You can call any of these clinics to book. If you have questions about which option is right for you, your doctor${nurseLine ? ` or our 24/7 nurse line at ${nurseLine}` : ""} can help. Reply STOP to opt out of these texts.`,
    state,
    trace: [],
  };
}

// ID card flow: check member ID + date of birth, then confirm the mailing address.
function verifyForIdCard(memberId: string, dateOfBirth: string, state: ConversationState): Turn {
  if (state.pendingEscalation) return verifyForHandoff(memberId, dateOfBirth, state);

  const call = executeTool("verify_member", { member_id: memberId, date_of_birth: dateOfBirth }, state);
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

function nextTurn(text: string, state: ConversationState): Turn {
  const say = (reply: string, nextState = state): Turn => ({ reply, state: nextState, trace: [] });

  // A handoff can be on hold without a script step if Claude was answering until now.
  const pending = state.pendingEscalation;
  const step = state.script?.step ?? (pending ? (state.outreach ? "outreach_awaiting_dob" : "awaiting_member_id") : undefined);
  const gaveDetails = !!parseMemberId(text) || !!parseDateOfBirth(text);

  // Safety checks run on every turn, before any flow logic. The first two never wait for verification.
  if (soundsLikeEmergency(text)) return escalate("clinical_question", text, state, { emergency: true });
  if (FRUSTRATED.test(text)) return escalate("frustration", text, state);

  // Asked to verify, and they can't or won't (or just want the person): hand off anyway.
  const askedToVerify = !!pending || step === "awaiting_member_id" || step === "awaiting_dob";
  if (askedToVerify && !gaveDetails) {
    const declined = soundsLikeDecline(text) || NO.test(text.trim()) || (!!pending && WANTS_HUMAN.test(text));
    if (declined) return escalate(pending?.reason ?? "requested_human", text, state, { declined: true });
  }

  if (!(pending && gaveDetails)) {
    if (CLINICAL.test(text)) return escalate("clinical_question", text, state);
    if (WANTS_HUMAN.test(text)) return escalate("requested_human", text, state);
  }

  // Couldn't read their answer. With a handoff on hold, the executor limits how often we ask.
  const askAgain = (reply: string): Turn => (pending ? escalate(pending.reason, text, state, { askAgain: reply }) : say(reply));

  switch (step) {
    case "outreach_awaiting_dob":
      if (pending && !parseDateOfBirth(text)) return askAgain("Sorry, I didn't catch that. What's your date of birth? (MM/DD/YYYY)");
      return outreachVerify(text, state);

    case "outreach_follow_up":
      return outreachFollowUp(state);

    case "awaiting_member_id": {
      const memberId = parseMemberId(text);
      if (!memberId) {
        return askAgain("I didn't catch a member ID. It's on your current card and looks like NSH-123456. What's your member ID?");
      }
      // Member ID and date of birth in one message: verify straight away.
      if (parseDateOfBirth(text)) return verifyForIdCard(memberId, text, state);
      return say("Thanks. And what's your date of birth? (MM/DD/YYYY)", {
        ...state,
        script: { step: "awaiting_dob", pendingMemberId: memberId },
      });
    }

    case "awaiting_dob": {
      if (!parseDateOfBirth(text)) {
        return askAgain("Sorry, I didn't catch that. What's your date of birth? (MM/DD/YYYY)");
      }
      // Use a corrected ID if they sent one along with the date.
      return verifyForIdCard(parseMemberId(text) ?? state.script?.pendingMemberId ?? "", text, state);
    }

    case "confirming_address": {
      if (NO.test(text.trim())) return escalate("address_change", text, state);
      if (!YES.test(text.trim())) {
        return say("Sorry, I didn't catch that. Should I mail the card to that address? Please reply yes or no.");
      }

      const call = executeTool("order_id_card", {}, state);
      if (!call.trace.ok) return escalate("requested_human", text, state, { trace: [call.trace] });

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
        "I can help you order a replacement ID card. For anything else, just say \"agent\" and I'll connect you to someone on our team.",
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
