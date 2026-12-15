// Claude responder: Nova's replies come from Claude, using tool use for every lookup
// and action. Runs a small tool-use loop for each member message (see README).
import Anthropic from "@anthropic-ai/sdk";
import { SPECIALTIES } from "../tools";
import { buildSystemPrompt } from "./prompt";
import { executeTool } from "./tool-executor";
import { ESCALATION_REASONS, type ChatMessage, type ConversationState, type Responder, type ToolTrace } from "./types";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

// Cost and latency guardrails.
const MAX_TOKENS = 1024; // per Claude response; includes the model's thinking, so leave headroom
const MAX_TOOL_ROUNDS = 5; // Claude can call tools at most this many times per member message

// Reads ANTHROPIC_API_KEY from the environment. Short timeout + one retry so a slow
// API falls back to the scripted responder quickly instead of hanging the demo.
const client = new Anthropic({ timeout: 15_000, maxRetries: 1 });

// The tools Claude can call. Each one is carried out by executeTool().
const TOOLS: Anthropic.Tool[] = [
  {
    name: "verify_member",
    description:
      "Verify the member's identity. Required before sharing any member details, looking up benefits, or ordering an ID card.",
    input_schema: {
      type: "object",
      properties: {
        member_id: { type: "string", description: "Member ID as given, e.g. NSH-100101" },
        date_of_birth: { type: "string", description: "Date of birth as the member gave it (MM/DD/YYYY or YYYY-MM-DD)" },
      },
      required: ["member_id", "date_of_birth"],
    },
  },
  {
    name: "get_benefits",
    description:
      "Look up the verified member's plan benefits and costs. Returns matching services, or all services if nothing matches.",
    input_schema: {
      type: "object",
      properties: {
        service: {
          type: "string",
          description: "What the member asked about, e.g. 'specialist visit', 'dental', 'prescriptions', or 'overview'",
        },
      },
      required: ["service"],
    },
  },
  {
    name: "order_id_card",
    description:
      "Order a replacement ID card for the verified member, mailed to the address on file. Only call after the member confirms that address.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "find_providers",
    description:
      "Find the nearest in-network providers accepting new patients. Filters to the member's plan if they are verified.",
    input_schema: {
      type: "object",
      properties: {
        specialty: { type: "string", enum: [...SPECIALTIES] },
        zip: { type: "string", description: "5-digit ZIP code to search near" },
      },
      required: ["specialty", "zip"],
    },
  },
  {
    name: "escalate_to_agent",
    description:
      "Hand the conversation to a human agent. Use for clinical questions, requests for a person, frustration, or address changes. If the member isn't verified, the system holds the handoff and tells you to verify first, except for possible emergencies and frustration. Always follow the instruction in the result.",
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string", enum: ESCALATION_REASONS },
        summary: { type: "string", description: "1–2 sentences for the agent: what the member needs and how they feel. Don't mention whether they're verified; the agent's screen shows that." },
        possible_emergency: {
          type: "boolean",
          description: "True if the member could be in danger right now, e.g. chest pain, trouble breathing, overdose, thoughts of self-harm. Hands off immediately.",
        },
        member_declined_verification: {
          type: "boolean",
          description: "True only if the member refused to verify, doesn't have their ID, or asked again for a person instead of verifying.",
        },
      },
      required: ["reason", "summary"],
    },
  },
];

// Our transcript is "member"/"nova" text. Claude expects "user"/"assistant", and the
// conversation must start with a user message, so drop Nova's opening greeting.
function toClaudeMessages(messages: ChatMessage[]): Anthropic.MessageParam[] {
  const firstMember = messages.findIndex((m) => m.role === "member");
  return messages.slice(firstMember).map((m) => ({
    role: m.role === "member" ? "user" : "assistant",
    content: m.text,
  }));
}

// If a handoff is on hold and the member's reply gave no ID or date (no digits), Nova has just
// asked again without calling a tool. Count it, so the prompt can tell Claude when to stop asking.
function countUnansweredAsk(state: ConversationState, before: ConversationState, memberText: string): ConversationState {
  const pending = state.pendingEscalation;
  if (!pending || !before.pendingEscalation || pending.asks !== before.pendingEscalation.asks || /\d/.test(memberText)) return state;
  return { ...state, pendingEscalation: { ...pending, asks: pending.asks + 1 } };
}

export const claudeResponder: Responder = {
  async respond(messages: ChatMessage[], initialState: ConversationState) {
    const conversation = toClaudeMessages(messages);
    // Built once per member message, so the prompt doesn't change mid-loop.
    const system = buildSystemPrompt(initialState);
    let state = initialState;
    const trace: ToolTrace[] = [];
    const turn = {
      memberText: messages[messages.length - 1].text,
      askedEarlier: !!initialState.pendingEscalation,
    };

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: "low" },
        system,
        tools: TOOLS,
        messages: conversation,
      });

      // Claude wants to use tools: run each one, send the results back, and loop.
      if (response.stop_reason === "tool_use" && round < MAX_TOOL_ROUNDS) {
        conversation.push({ role: "assistant", content: response.content });

        const toolResults: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          const outcome = executeTool(block.name, block.input as Record<string, unknown>, state, turn);
          state = outcome.state;
          trace.push(outcome.trace);
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(outcome.result),
            is_error: !outcome.trace.ok,
          });
        }
        conversation.push({ role: "user", content: toolResults });
        continue;
      }

      // Anything other than a normal finish (refusal, hit max_tokens, too many rounds)
      // is treated as an error, so the caller falls back to the scripted responder.
      if (response.stop_reason !== "end_turn") {
        throw new Error(`Claude stopped with stop_reason=${response.stop_reason} on round ${round + 1}`);
      }

      const reply = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim();
      if (!reply) throw new Error("Claude returned no text");

      return { reply, state: countUnansweredAsk(state, initialState, turn.memberText), mode: "live", trace };
    }

    throw new Error("Tool-use loop ended without a reply");
  },
};
