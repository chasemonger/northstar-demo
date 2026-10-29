// Runs one tool call for either responder and applies Nova's rules IN CODE:
//   - get_benefits and order_id_card refuse unless identity is verified
//   - order_id_card always uses the verified member (it takes no member ID)
//   - the 2nd failed verification escalates automatically, whatever the model decides
//   - on outreach texts: verification always checks the member we texted, health details
//     (the care gap) are only returned after verification, and find_providers waits for it too
// Returns the result (sent back to Claude), the updated state, and a masked trace for the UI.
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
import {
  ESCALATION_LABELS,
  ESCALATION_REASONS,
  MAX_FAILED_VERIFICATIONS,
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
          { ...state, verifiedMemberId: member.memberId },
          `Verified ${member.firstName} (${plan?.name})`,
        );
      }

      const failedVerifications = state.failedVerifications + 1;
      const attemptsLeft = MAX_FAILED_VERIFICATIONS - failedVerifications;
      if (attemptsLeft <= 0) {
        // Code-enforced rule: escalate on the 2nd failure, regardless of what the model does next.
        const escalated = escalateState({ ...state, failedVerifications }, "failed_verification", "Member could not be verified after 2 attempts.");
        return outcome(
          name,
          input,
          { verified: false, escalated: true, instruction: `Do not ask again. ${ESCALATION_REPLY_GUIDANCE.failed_verification}` },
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

    case "escalate_to_agent": {
      const reason = str(rawInput.reason) as EscalationReason;
      const summary = str(rawInput.summary);
      const validReason = ESCALATION_REASONS.includes(reason) ? reason : "requested_human";
      return outcome(
        name,
        { reason: validReason },
        { escalated: true, instruction: ESCALATION_REPLY_GUIDANCE[validReason] },
        escalateState(state, validReason, summary),
        `Escalated: ${ESCALATION_LABELS[validReason]}`,
      );
    }

    default:
      return outcome(name, {}, { error: `Unknown tool: ${name}` }, state, "Unknown tool", false);
  }
}

function escalateState(state: ConversationState, reason: EscalationReason, summary: string): ConversationState {
  return withOutreachOutcome({ ...state, status: "escalated", escalation: { reason, summary }, script: null }, "escalated");
}

// Records the outreach result on the conversation (no-op for regular chats).
function withOutreachOutcome(state: ConversationState, outcome: OutreachOutcome): ConversationState {
  if (!state.outreach) return state;
  return { ...state, outreach: { ...state.outreach, outcome: advanceOutcome(state.outreach.outcome, outcome) } };
}
