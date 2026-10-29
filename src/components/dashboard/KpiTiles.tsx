// The four headline numbers: simulated pilot baseline + this demo session.
import { formatNumber, formatPercent } from "@/lib/format";
import { agentHoursSaved, containmentRate, type DashboardMetrics } from "@/lib/metrics";
import FlashValue from "./FlashValue";

export default function KpiTiles({
  total,
  live,
  handleMinutes,
}: {
  total: DashboardMetrics;
  live: DashboardMetrics;
  handleMinutes: number;
}) {
  const rate = containmentRate(total);
  const tiles = [
    {
      label: "Conversations handled",
      value: formatNumber(total.handled),
      liveAdded: live.handled,
      note: "Member sent at least one message",
    },
    {
      label: "Containment rate",
      value: rate === null ? "—" : formatPercent(rate),
      liveAdded: 0, // a rate doesn't add up; the session strip shows the live rate
      note: "Resolved by Nova, no human needed",
    },
    {
      label: "Agent hours saved",
      value: formatNumber(agentHoursSaved(total, handleMinutes)),
      liveAdded: 0,
      note: `Contained × ${handleMinutes}-min average handle time`,
    },
    {
      label: "Escalated to an agent",
      value: formatNumber(total.escalated),
      liveAdded: live.escalated,
      note: "Handed off with a summary",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-500">{tile.label}</p>
            {tile.liveAdded > 0 && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                +{tile.liveAdded} live
              </span>
            )}
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            <FlashValue value={tile.value} />
          </p>
          <p className="mt-1 text-xs text-slate-500">{tile.note}</p>
        </div>
      ))}
    </div>
  );
}
