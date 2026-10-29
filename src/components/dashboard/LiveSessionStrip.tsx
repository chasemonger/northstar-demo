// Live-only numbers from this demo session. With a ~4,800-conversation baseline, one
// demo chat barely moves the headline rate, so this strip shows the session on its own.
import { formatNumber, formatPercent } from "@/lib/format";
import { agentHoursSaved, containmentRate, type DashboardMetrics } from "@/lib/metrics";
import FlashValue from "./FlashValue";

export default function LiveSessionStrip({ live, handleMinutes }: { live: DashboardMetrics; handleMinutes: number }) {
  const rate = containmentRate(live);
  const hasActivity = live.handled > 0 || live.outreach.sent > 0;

  const stats = [
    { label: "Handled", value: formatNumber(live.handled) },
    { label: "Contained", value: rate === null ? "0" : `${live.contained} (${formatPercent(rate, 0)})` },
    { label: "Escalated", value: formatNumber(live.escalated) },
    { label: "Outreach sent", value: formatNumber(live.outreach.sent) },
    { label: "Agent time saved", value: `${formatNumber(agentHoursSaved(live, handleMinutes) * 60)} min` },
  ];

  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-brand-100 bg-brand-50/60 px-5 py-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-900">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        This demo session
      </p>

      {hasActivity ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {stats.map((stat) => (
            <div key={stat.label} className="flex items-baseline gap-2">
              <dt className="text-sm text-slate-600">{stat.label}</dt>
              <dd className="text-sm font-semibold text-slate-900">
                <FlashValue value={stat.value} />
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-slate-600">
          No live activity yet. Chat with Nova on the member view, or send a care-gap outreach, and watch the
          numbers move.
        </p>
      )}
    </div>
  );
}
