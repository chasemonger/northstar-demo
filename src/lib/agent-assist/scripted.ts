// Scripted suggested replies: used when Claude isn't available. One small set of
// templates per escalation reason, personalized with the member's first name.
// Kept generic: they're shown for any conversation, not just the seeded ones.
import type { EscalationReason } from "../responder/types";
import { DEFAULT_NURSE_LINE } from "./snapshot";
import type { MemberSnapshot } from "./types";

export function scriptedSuggestions(
  reason: EscalationReason,
  snapshot: MemberSnapshot | null,
  agentName: string,
): string[] {
  const hi = snapshot ? `Hi ${snapshot.name.split(" ")[0]}, this is ${agentName}` : `Hi, this is ${agentName}`;
  const nurseLine = snapshot?.nurseLinePhone ?? DEFAULT_NURSE_LINE;

  const templates: Record<EscalationReason, string[]> = {
    clinical_question: [
      `${hi} from Northstar. I'm sorry you're dealing with this. I can connect you right now with one of our nurses, who can talk through your question — would that be okay?`,
      `${hi}. Thanks for reaching out about this. Our 24/7 nurse line can help right away at ${nurseLine}. Would you like me to transfer you?`,
      `${hi}. Before I connect you with a nurse, are you feeling okay right now? If symptoms feel severe, please call 911.`,
    ],
    requested_human: [
      `${hi} from Northstar Member Services. I've read through your chat — how can I help?`,
      `${hi}. Thanks for waiting. I can see your conversation with Nova. What can I take care of for you today?`,
      `${hi}. I'm here to help. Could you tell me a bit more about what you need?`,
    ],
    frustration: [
      `${hi}. I'm really sorry for the trouble — I've read your conversation and I'm going to help get this sorted out today.`,
      `${hi}. I understand how frustrating this is, and I'm sorry you've had to reach out about it. Let me look into it right now.`,
      `${hi}. Thank you for your patience. So I can fix this properly, could you tell me a little more about what happened?`,
    ],
    failed_verification: [
      `${hi} from Northstar. I'm sorry you had trouble verifying. I can help — could you confirm your full name and the phone number on your account?`,
      `${hi}. No problem, let's get you verified another way. What's your full name and home ZIP code?`,
      `${hi}. I can help with your question once I verify your identity. Do you have your Northstar ID card handy?`,
    ],
    address_change: [
      `${hi}. I can update your mailing address. What's the new address?`,
      `${hi}. Happy to help with that. Once we update your address, I'll make sure your new ID card goes there. What's the new address?`,
      `${hi}. Before I make changes, can you confirm the phone number on your account?`,
    ],
  };
  return templates[reason];
}
