// Runs one tool call for either responder and applies Nova's rules IN CODE:
//   - get_benefits and order_id_card refuse unless identity is verified
//   - order_id_card always uses the verified member (it takes no member ID)
//   - the 2nd failed verification escalates automatically, whatever the model decides
//   - escalate_to_agent for an unverified member is held until they verify, then completed
//     automatically. Emergencies and frustration skip this, and declining never blocks the member
//   - on outreach texts: verification always checks the member we texted, health details
//     (the care gap) are only returned after verification, and find_providers waits for it too
// Returns the result (sent back to Claude), the updated state, and a masked trace for the UI.
import { maskDates } from "../format";
import { advanceOutcome } from "../outreach";
import {
  findMember,
  findPlan,
  findProviders,
  formatAddress,
  getBenefits,
  getCareGapDetails,
  orderIdCard,
  verifyMember,
} from "../tools";
import { soundsLikeDecline, soundsLikeEmergency } from "./signals";
import {
  ESCALATION_LABELS,
  ESCALATION_REASONS,
  MAX_FAILED_VERIFICATIONS,
  MAX_VERIFICATION_ASKS,
  type ConversationState,
  type EscalationReason,
  type OutreachOutcome,
  type ToolTrace,
} from "./types";

export interface ToolOutcome {
  result: Record<string, unknown>;
  state: ConversationState;
  trace: ToolTrace;
}

// What the escalation gate needs to know about the member's latest message.
export interface TurnContext {
  memberText: string;
  askedEarlier: boolean; // a handoff was already on hold before this message, so they've been asked to verify
}

const MAX_SUMMARY_LENGTH = 800;

const MASKED_DOB = "••/••/••••";

// Returned to Claude after escalating, so its final message to the member is consistent.
const CONNECTING = "say you're connecting them to an agent who will see this conversation, so they won't need to repeat themselves.";
const ESCALATION_REPLY_GUIDANCE: Record<EscalationReason, string> = {
  clinical_question: `Reply in 2–3 sentences: say you're sorry they're dealing with this, say you can't give medical advice, ${CONNECTING} Add: if this is an emergency, call 911.`,
  requested_human: `Reply in 1–2 sentences: ${CONNECTING}`,
  frustration: `Reply in 1–2 sentences: apologize sincerely for the frustration and ${CONNECTING}`,
  failed_verification: `Reply in 1–2 sentences: say you couldn't verify their identity and ${CONNECTING}`,
  address_change: `Reply in 1–2 sentences: say updating an address needs a team member and ${CONNECTING}`,
};

const EMERGENCY_GUIDANCE = `Reply in 2–3 sentences: first, tell them to call 911 right away if this could be an emergency; say you can't give medical advice; and ${CONNECTING} Don't ask for their member ID or date of birth.`;
const NO_ADVICE = "Also say you can't give medical advice, and that if this is an emergency they should call 911.";

// Returned when a handoff is held until the member verifies.
function holdGuidance(reason: EscalationReason, outreach: boolean): string {
  const opening =
    reason === "clinical_question"
      ? "say you're sorry they're dealing with this and you can't give medical advice, but an agent can help; if this is an emergency, call 911"
      : "say you can get them to an agent";
  const details = outreach ? "date of birth (MM/DD/YYYY)" : "member ID and date of birth";
  return `NOT escalated yet: verify first. Don't say you're connecting them now. Reply in 2–3 short sentences: ${opening}; then ask for their ${details} "so the agent has your information ready", and say it's fine if they don't have it. When they answer, call verify_member; the handoff then completes by itself. If they decline or don't have it, call escalate_to_agent again with member_declined_verification true.`;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function outcome(
  tool: string,
  input: Record<string, string>,
  result: Record<string, unknown>,
  state: ConversationState,
  summary: string,
  ok = true,
): ToolOutcome {
  return { result, state, trace: { tool, input, summary, ok } };
}

function notVerified(tool: string, input: Record<string, string>, state: ConversationState) {
  return outcome(
    tool,
    input,
    { error: "Identity not verified. Ask for member ID and date of birth, then call verify_member." },
    state,
    "Blocked: identity not verified",
    false,
  );
}

export function executeTool(
  name: string,
  rawInput: Record<string, unknown>,
  state: ConversationState,
  turn: TurnContext = { memberText: "", askedEarlier: false },
): ToolOutcome {
  switch (name) {
    case "verify_member": {
      // Outreach: we know who we texted, so always check against that member,
      // whatever ID the model passes. It can't be pointed at someone else.
      const memberId = state.outreach ? state.outreach.memberId : str(rawInput.member_id);
      const dateOfBirth = str(rawInput.date_of_birth);
      const input = { member_id: state.outreach ? `${memberId} (outreach recipient)` : memberId, date_of_birth: MASKED_DOB };

      if (state.failedVerifications >= MAX_FAILED_VERIFICATIONS) {
        return outcome(name, input, { verified: false, error: "Too many failed attempts. Escalate to an agent." }, state, "Locked: too many attempts", false);
      }

      const member = verifyMember(memberId, dateOfBirth);
      if (member) {
        const plan = findPlan(member.planId);
        const verifiedState = { ...state, verifiedMemberId: member.memberId };

        // Code-enforced rule: a handoff that was waiting on verification completes now.
        if (state.pendingEscalation) {
          const { reason: heldReason, summary } = state.pendingEscalation;
          const reason = heldReason === "failed_verification" ? "requested_human" : heldReason; // they did verify
          return outcome(
            name,
            input,
            {
              verified: true,
              firstName: member.firstName,
              escalated: true,
              instruction: `Thank them by first name. Don't share other details or ask anything else. ${ESCALATION_REPLY_GUIDANCE[reason]}`,
            },
            escalateState(verifiedState, reason, `${member.firstName} ${member.lastName} (verified, ${plan?.name}). ${summary}`),
            `Verified ${member.firstName} — handoff completed: ${ESCALATION_LABELS[reason]}`,
          );
        }

        return outcome(
          name,
          input,
          {
            verified: true,
            firstName: member.firstName,
            planName: plan?.name,
            mailingAddressOnFile: formatAddress(member.mailingAddress),
            homeZip: member.mailingAddress.zip,
            // Outreach only: the reason we texted, now that it's safe to share.
            ...(state.outreach ? { outreachCareGap: getCareGapDetails(member.memberId) } : {}),
          },
          verifiedState,
          `Verified ${member.firstName} (${plan?.name})`,
        );
      }

      const failedVerifications = state.failedVerifications + 1;
      const attemptsLeft = MAX_FAILED_VERIFICATIONS - failedVerifications;
      if (attemptsLeft <= 0) {
        // Code-enforced rule: escalate on the 2nd failure, regardless of what the model does next.
        // If a handoff was already waiting, keep its reason: it's why the member needs a person.
        // The agent desktop shows the failed verification separately.
        const pending = state.pendingEscalation;
        const reason = pending?.reason ?? "failed_verification";
        const escalated = escalateState(
          { ...state, failedVerifications },
          reason,
          `${pending ? `${pending.summary} ` : ""}Member could not be verified after ${MAX_FAILED_VERIFICATIONS} attempts.`,
        );
        return outcome(
          name,
          input,
          { verified: false, escalated: true, instruction: `Do not ask again. ${ESCALATION_REPLY_GUIDANCE.failed_verification}${reason === "clinical_question" ? ` ${NO_ADVICE}` : ""}` },
          escalated,
          `No match (${failedVerifications} of ${MAX_FAILED_VERIFICATIONS}) — escalated`,
          false,
        );
      }
      return outcome(
        name,
        input,
        { verified: false, attemptsLeft },
        { ...state, failedVerifications },
        `No match (${failedVerifications} of ${MAX_FAILED_VERIFICATIONS})`,
        false,
      );
    }

    case "get_benefits": {
      const service = str(rawInput.service);
      const input = { service };
      if (!state.verifiedMemberId) return notVerified(name, input, state);

      const benefits = getBenefits(state.verifiedMemberId, service);
      if (!benefits) return outcome(name, input, { error: "Plan not found." }, state, "Plan not found", false);
      return outcome(name, input, benefits, state, `${benefits.planName}: ${benefits.services.length} service(s)`);
    }

    case "order_id_card": {
      const input = {};
      if (!state.verifiedMemberId) return notVerified(name, input, state);

      const order = orderIdCard(state.verifiedMemberId);
      if (!order) return outcome(name, input, { error: "Order failed." }, state, "Order failed", false);
      return outcome(name, input, order, state, `Ordered — ${order.confirmationNumber}`);
    }

    case "find_providers": {
      const specialty = str(rawInput.specialty);
      const zip = str(rawInput.zip);
      const input = { specialty, zip };
      // Outreach: which specialty we search for hints at the health topic, so wait for verification.
      if (state.outreach && !state.verifiedMemberId) return notVerified(name, input, state);
      const planId = state.verifiedMemberId ? findMember(state.verifiedMemberId)?.planId ?? null : null;

      const results = findProviders(specialty, zip, planId);
      if (!results) {
        return outcome(name, input, { error: "That ZIP code is outside the demo service area (Twin Cities)." }, state, `ZIP ${zip} not in service area`, false);
      }
      return outcome(
        name,
        input,
        { providers: results, filteredToMemberPlan: planId !== null },
        results.length > 0 ? withOutreachOutcome(state, "providers_shown") : state,
        `${results.length} provider(s) near ${zip}`,
      );
    }

    case "escalate_to_agent":
      return escalateOrHold(rawInput, state, turn);

    default:
      return outcome(name, {}, { error: `Unknown tool: ${name}` }, state, "Unknown tool", false);
  }
}

// The escalation gate: hand off now, or hold the handoff and ask the member to verify first.
function escalateOrHold(rawInput: Record<string, unknown>, state: ConversationState, turn: TurnContext): ToolOutcome {
  const tool = "escalate_to_agent";
  const pending = state.pendingEscalation ?? null;
  const summary = str(rawInput.summary);
  const requested = ESCALATION_REASONS.includes(rawInput.reason as EscalationReason)
    ? (rawInput.reason as EscalationReason)
    : "requested_human";

  const handOff = (reason: EscalationReason, fullSummary: string, instruction: string, note = "", from = state) =>
    outcome(
      tool,
      { reason },
      { escalated: true, instruction },
      escalateState(from, reason, fullSummary),
      `Escalated: ${ESCALATION_LABELS[reason]}${note}`,
    );
  // Keeps the original request in front when something new happens while a handoff is on hold.
  const withPending = (text: string) => (pending ? `${pending.summary} ${text}` : text);

  if (state.status === "escalated") {
    return outcome(tool, { reason: requested }, { escalated: true, note: "Already escalated. Follow the earlier instruction." }, state, "Already escalated");
  }

  // Emergencies never wait. Either signal is enough: the model's flag or the member's own words.
  if (rawInput.possible_emergency === true || soundsLikeEmergency(turn.memberText)) {
    return handOff("clinical_question", withPending(`Possible emergency. ${summary}`), EMERGENCY_GUIDANCE, " (possible emergency)");
  }
  if (state.verifiedMemberId) return handOff(requested, summary, ESCALATION_REPLY_GUIDANCE[requested]);

  // Frustration never waits either. If a handoff was already on hold, keep its reason.
  if (requested === "frustration") {
    const reason = pending?.reason ?? "frustration";
    const advice = reason === "clinical_question" ? ` ${NO_ADVICE}` : "";
    return handOff(reason, withPending(summary), `${ESCALATION_REPLY_GUIDANCE.frustration}${advice}`);
  }
  if (state.failedVerifications >= MAX_FAILED_VERIFICATIONS) {
    return handOff(requested, summary, ESCALATION_REPLY_GUIDANCE[requested]);
  }

  // Never block the member: hand off unverified if they declined, or if we've asked enough.
  // The model's "declined" flag only counts once they've been asked, or if their own words
  // back it up, so it can't be used to skip asking.
  const declined = rawInput.member_declined_verification === true && (turn.askedEarlier || soundsLikeDecline(turn.memberText));
  const askedEnough = turn.askedEarlier && pending !== null && pending.asks >= MAX_VERIFICATION_ASKS;
  if (declined || askedEnough) {
    const heldReason = pending?.reason ?? requested;
    const reason = heldReason === "failed_verification" ? "requested_human" : heldReason;
    return handOff(
      reason,
      `${pending?.summary ?? summary} Member declined or couldn't provide their ID.`,
      `Say that's no problem. ${ESCALATION_REPLY_GUIDANCE[reason]}`,
      " (unverified)",
      { ...state, verificationDeclined: true },
    );
  }

  // Hold. A repeat call keeps the first request, unless it turns out to be a clinical question.
  const keep = pending !== null && (pending.reason === "clinical_question" || requested !== "clinical_question");
  const held = keep ? pending : { reason: requested, summary: cleanSummary(summary) };
  const asks = pending ? pending.asks + (turn.askedEarlier ? 1 : 0) : 1;
  return outcome(
    tool,
    { reason: held.reason },
    { escalated: false, instruction: holdGuidance(held.reason, !!state.outreach) },
    { ...state, pendingEscalation: { reason: held.reason, summary: held.summary, asks } },
    `On hold: verify first (${ESCALATION_LABELS[held.reason]})`,
    false,
  );
}

// Summaries are shown to the agent, so dates of birth are masked and the length is capped.
function cleanSummary(summary: string): string {
  return maskDates(summary).slice(0, MAX_SUMMARY_LENGTH);
}

// The first escalation wins; later ones in the same turn don't overwrite its reason.
function escalateState(state: ConversationState, reason: EscalationReason, summary: string): ConversationState {
  if (state.status === "escalated") return state;
  return withOutreachOutcome(
    { ...state, status: "escalated", escalation: { reason, summary: cleanSummary(summary) }, pendingEscalation: null, script: null },
    "escalated",
  );
}

// Records the outreach result on the conversation (no-op for regular chats).
function withOutreachOutcome(state: ConversationState, outcome: OutreachOutcome): ConversationState {
  if (!state.outreach) return state;
  return { ...state, outreach: { ...state.outreach, outcome: advanceOutcome(state.outreach.outcome, outcome) } };
}
