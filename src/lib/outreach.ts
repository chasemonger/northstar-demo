// The proactive care-gap outreach campaign: who Nova texts first, and what it says.
// Safe to use in the browser (no member data here beyond the recipient's ID).
import type { OutreachOutcome } from "./responder/types";

export const CARE_GAP_CAMPAIGN = {
  id: "colorectal-screening-2026",
  name: "Colorectal screening reminder",
  memberId: "NSH-100103", // synthetic member with an overdue colorectal screening
  recipientLabel: "Linda V.",
  careGapId: "GAP-COL-100103",
  serviceId: "colorectal-screening", // the covered service in benefits.json

  // The first text can show on a lock screen, so it has no name and no health details.
  firstText:
    "Hi, this is Nova from Northstar Health Plan. You're due for a preventive screening that's covered at no cost to you. To see the details, reply with your date of birth (MM/DD/YYYY). Reply STOP to opt out.",

  // Approved campaign content: the covered ways to get screened, and who provides each.
  // Nova presents these as equal options and never recommends one.
  options: [
    { name: "At-home stool test", detail: "a simple kit you do at home, ordered by a primary care clinic" },
    { name: "Colonoscopy", detail: "done at a clinic by a gastroenterologist (GI doctor)" },
  ],
  // 1 GI clinic for a colonoscopy + 2 primary care clinics that can order the at-home test.
  providerMix: [
    { specialty: "Gastroenterology", count: 1 },
    { specialty: "Primary Care", count: 2 },
  ],
} as const;

// Outcomes only move forward. "escalated" and "opted_out" replace any earlier outcome.
const OUTCOME_ORDER: OutreachOutcome[] = ["no_response", "engaged", "providers_shown", "escalated", "opted_out"];

export function advanceOutcome(current: OutreachOutcome, next: OutreachOutcome): OutreachOutcome {
  return OUTCOME_ORDER.indexOf(next) > OUTCOME_ORDER.indexOf(current) ? next : current;
}

// Standard SMS keywords. Carriers expect programs to honor these exactly, so they're
// matched in code, never left to the AI.
const STOP_WORDS = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"];
const HELP_WORDS = ["HELP", "INFO"];

export type SmsKeyword = "stop" | "help";

// Only a message that is just the keyword counts ("stop" yes, "please don't stop helping me" no).
export function parseSmsKeyword(text: string): SmsKeyword | null {
  const word = text.trim().replace(/[.!]+$/, "").toUpperCase();
  if (STOP_WORDS.includes(word)) return "stop";
  if (HELP_WORDS.includes(word)) return "help";
  return null;
}
