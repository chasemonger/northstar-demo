// Shapes shared by the agent desktop (browser) and the agent API routes (server).
import type { EscalationReason, FallbackReason, ResponderMode, VerificationStatus } from "../responder/types";

// The (fictional) human agent working the desktop in this demo.
export const AGENT_NAME = "Jordan";
export const AGENT_TEAM = "Member Services";

// What the agent sees about a verified member. Age instead of date of birth.
export interface MemberSnapshot {
  memberId: string;
  name: string;
  age: number;
  planName: string;
  planType: string;
  memberSince: string;
  phone: string;
  mailingAddress: string;
  primaryCare: { name: string; clinic: string; phone: string } | null;
  careGaps: { measure: string; status: string; dueDate: string }[];
  nurseLinePhone: string;
}

export interface SuggestionRequest {
  transcript: { role: "member" | "nova" | "agent"; text: string }[];
  reason: EscalationReason;
  summary: string;
  verifiedMemberId: string | null;
  verification: VerificationStatus;
}

export interface SuggestionResult {
  suggestions: string[];
  mode: ResponderMode;
  fallbackReason?: FallbackReason;
}
