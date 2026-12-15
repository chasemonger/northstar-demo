// Turns the demo store into dashboard numbers.
//
// Two sources, kept separate so the screen can label them honestly:
//   - live:     conversations from this demo session (seeded queue items are left out)
//   - baseline: a simulated 30-day pilot from data/dashboard-baseline.json, so the
//               dashboard looks realistic on a cold open
// The headline tiles show baseline + live; the "This demo session" strip shows live only.
import baseline from "../../data/dashboard-baseline.json";
import { memberMessageCount, type DemoData } from "./demo-store";
import { ESCALATION_REASONS, type EscalationReason } from "./responder/types";

export const BASELINE_LABEL = baseline.label;

export interface OutreachFunnel {
  sent: number;
  engaged: number; // replied and is still talking to Nova (includes providers shown)
  providersShown: number;
  optedOut: number;
  escalated: number;
}

export interface DashboardMetrics {
  handled: number; // the member sent at least one message
  contained: number; // handled, and Nova never handed off to a human
  escalated: number;
  escalationsByReason: Record<EscalationReason, number>;
  outreach: OutreachFunnel;
}

function emptyReasons(): Record<EscalationReason, number> {
  return Object.fromEntries(ESCALATION_REASONS.map((r) => [r, 0])) as Record<EscalationReason, number>;
}

export function liveMetrics(data: DemoData | null): DashboardMetrics {
  const metrics: DashboardMetrics = {
    handled: 0,
    contained: 0,
    escalated: 0,
    escalationsByReason: emptyReasons(),
    outreach: { sent: 0, engaged: 0, providersShown: 0, optedOut: 0, escalated: 0 },
  };

  for (const c of data?.conversations ?? []) {
    if (c.seeded) continue; // already part of the baseline story

    const outcome = c.state.outreach?.outcome;
    if (outcome) {
      metrics.outreach.sent += 1;
      if (outcome === "engaged" || outcome === "providers_shown") metrics.outreach.engaged += 1;
      if (outcome === "providers_shown") metrics.outreach.providersShown += 1;
      if (outcome === "opted_out") metrics.outreach.optedOut += 1;
      if (outcome === "escalated") metrics.outreach.escalated += 1;
    }

    // An outreach text the member never answered isn't a handled conversation.
    if (memberMessageCount(c) === 0) continue;
    // Waiting to verify before a handoff: it needs a person, so it isn't contained. Counted once it's handed off.
    if (c.state.pendingEscalation) continue;
    metrics.handled += 1;
    if (c.handoff) {
      metrics.escalated += 1;
      metrics.escalationsByReason[c.handoff.reason] += 1;
    } else {
      // Note: a chat still in progress counts as contained until it escalates.
      metrics.contained += 1;
    }
  }
  return metrics;
}

export function withBaseline(live: DashboardMetrics): DashboardMetrics {
  const base = baseline.escalationsByReason as Record<EscalationReason, number>;
  const escalationsByReason = emptyReasons();
  for (const reason of ESCALATION_REASONS) {
    escalationsByReason[reason] = base[reason] + live.escalationsByReason[reason];
  }
  const baseEscalated = ESCALATION_REASONS.reduce((sum, r) => sum + base[r], 0);

  return {
    handled: baseline.conversations.handled + live.handled,
    contained: baseline.conversations.contained + live.contained,
    escalated: baseEscalated + live.escalated,
    escalationsByReason,
    outreach: {
      sent: baseline.outreach.sent + live.outreach.sent,
      engaged: baseline.outreach.engaged + live.outreach.engaged,
      providersShown: baseline.outreach.providersShown + live.outreach.providersShown,
      optedOut: baseline.outreach.optedOut + live.outreach.optedOut,
      escalated: baseline.outreach.escalated + live.outreach.escalated,
    },
  };
}

// Share of handled conversations Nova resolved without a human (0–1), or null if none yet.
export function containmentRate(m: DashboardMetrics): number | null {
  return m.handled === 0 ? null : m.contained / m.handled;
}

export function agentHoursSaved(m: DashboardMetrics, handleMinutes: number): number {
  return (m.contained * handleMinutes) / 60;
}
