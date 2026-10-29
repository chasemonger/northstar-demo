// Why conversations went to a human, largest first.
import type { DashboardMetrics } from "@/lib/metrics";
import { ESCALATION_LABELS, ESCALATION_REASONS } from "@/lib/responder/types";
import BarRow from "./BarRow";
import Card from "./Card";

export default function EscalationReasons({ total, live }: { total: DashboardMetrics; live: DashboardMetrics }) {
  const rows = ESCALATION_REASONS.map((reason) => ({
    reason,
    total: total.escalationsByReason[reason],
    live: live.escalationsByReason[reason],
  })).sort((a, b) => b.total - a.total);
  const largest = Math.max(...rows.map((r) => r.total), 1);

  return (
    <Card
      title="Escalations by reason"
      description="Nova hands off on purpose: clinical questions always go to a person."
    >
      <div className="space-y-4">
        {rows.map((row) => (
          <BarRow
            key={row.reason}
            label={ESCALATION_LABELS[row.reason]}
            total={row.total}
            live={row.live}
            fraction={row.total / largest}
          />
        ))}
      </div>
    </Card>
  );
}
