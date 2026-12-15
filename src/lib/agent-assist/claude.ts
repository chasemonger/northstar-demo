// Claude-generated suggested replies for the human agent. A single call (no tools):
// Claude reads the handoff context and returns exactly 3 replies as structured JSON.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { ESCALATION_LABELS, type VerificationStatus } from "../responder/types";
import { DEFAULT_NURSE_LINE } from "./snapshot";
import type { MemberSnapshot, SuggestionRequest } from "./types";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
const client = new Anthropic({ timeout: 15_000, maxRetries: 1 });

const SYSTEM_PROMPT = `You help a human contact center agent at Northstar Health Plan (a Medicaid and ACA Marketplace health plan in Minnesota) reply to a member in a text chat. The member was handed off from Nova, the plan's AI assistant.

Write exactly 3 suggested replies the agent could send next. Each one:
- Is written as the agent, in first person, 1–3 short sentences, warm and plain-language, like a text message.
- Takes a different approach, for example: (1) acknowledge and take action, (2) ask one clarifying question, (3) offer a concrete next step.
- Uses only facts from the conversation and the member snapshot. Never invent claims status, dollar amounts, dates, or policies.
- Never gives medical advice: agents aren't clinicians. For clinical questions, don't ask about symptoms, timing, or medication details (that's for the nurse); offer a warm transfer to the 24/7 nurse line, and mention 911 if symptoms could be serious.
- If the member is NOT verified, doesn't share or reference account details, and helps verify identity first. Exception: if they declined to verify, don't ask again for the same details; help with what doesn't need an account, such as a nurse line transfer.
- If the agent hasn't spoken yet, opens by introducing themselves by name.`;

const OUTPUT_FORMAT = jsonSchemaOutputFormat({
  type: "object",
  properties: {
    suggestions: { type: "array", items: { type: "string" } },
  },
  required: ["suggestions"],
  additionalProperties: false,
});

const NOT_VERIFIED: Record<Exclude<VerificationStatus, "verified">, string> = {
  declined: "Member is NOT verified: they declined or didn't have their ID.",
  failed: "Member is NOT verified: the details they gave didn't match, twice.",
  not_verified: "Member is NOT verified: they were handed off right away, without being verified.",
};

function describeSnapshot(snapshot: MemberSnapshot | null, verification: VerificationStatus): string {
  if (!snapshot) return `${NOT_VERIFIED[verification === "verified" ? "not_verified" : verification]} Nurse line: ${DEFAULT_NURSE_LINE}.`;
  const gaps = snapshot.careGaps.map((g) => `${g.measure} (${g.status}, due ${g.dueDate})`).join("; ") || "none";
  return [
    `Verified member: ${snapshot.name}, age ${snapshot.age}, ${snapshot.memberId}`,
    `Plan: ${snapshot.planName} (${snapshot.planType}), member since ${snapshot.memberSince}`,
    `Primary care: ${snapshot.primaryCare ? `${snapshot.primaryCare.name}, ${snapshot.primaryCare.clinic}` : "none on file"}`,
    `Open care gaps: ${gaps}`,
    `Nurse line: ${snapshot.nurseLinePhone}`,
  ].join("\n");
}

export async function claudeSuggestions(
  request: SuggestionRequest,
  snapshot: MemberSnapshot | null,
  agentName: string,
): Promise<string[]> {
  const transcript = request.transcript
    .map((m) => `${m.role === "member" ? "Member" : m.role === "nova" ? "Nova (AI)" : `${agentName} (agent)`}: ${m.text}`)
    .join("\n");

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 1024,
    output_config: { effort: "low", format: OUTPUT_FORMAT },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Agent's name: ${agentName}
Escalation reason: ${ESCALATION_LABELS[request.reason]}
Nova's handoff summary: ${request.summary}

${describeSnapshot(snapshot, request.verification)}

Conversation so far:
${transcript}`,
      },
    ],
  });

  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    throw new Error(`Suggestions failed: stop_reason=${response.stop_reason}`);
  }
  const suggestions = response.parsed_output.suggestions.map((s) => s.trim()).filter(Boolean).slice(0, 3);
  if (suggestions.length < 2) throw new Error("Claude returned too few suggestions");
  return suggestions;
}
