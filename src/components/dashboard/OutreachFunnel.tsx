// The care-gap campaign: how many texts turned into a member seeing clinics near them.
import SendOutreachButton from "@/components/SendOutreachButton";
import { formatNumber, formatPercent } from "@/lib/format";
import type { DashboardMetrics } from "@/lib/metrics";
import BarRow from "./BarRow";
import Card from "./Card";
import FlashValue from "./FlashValue";

export default function OutreachFunnel({ total, live }: { total: DashboardMetrics; live: DashboardMetrics }) {
  const t = total.outreach;
  const l = live.outreach;
  const ofSent = (n: number) => (t.sent === 0 ? 0 : n / t.sent);

  const stages = [
    { label: "Texts sent", total: t.sent, live: l.sent },
    { label: "Member engaged", total: t.engaged, live: l.engaged },
    { label: "Providers shown", total: t.providersShown, live: l.providersShown },
  ];
  const sideOutcomes = [
    { label: "Opted out (STOP)", total: t.optedOut, live: l.optedOut },
    { label: "Escalated to an agent", total: t.escalated, live: l.escalated },
  ];

  return (
    <Card
      title="Care-gap outreach"
      description="Colorectal screening campaign: Nova texts first, then finds in-network clinics."
      action={<SendOutreachButton openInNewWindow />}
    >
      <div className="space-y-4">
        {stages.map((stage, i) => (
          <BarRow
            key={stage.label}
            label={stage.label}
            total={stage.total}
            live={stage.live}
            fraction={ofSent(stage.total)}
            suffix={i === 0 ? undefined : `${formatPercent(ofSent(stage.total), 0)} of sent`}
          />
        ))}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        {sideOutcomes.map((outcome) => (
          <div key={outcome.label}>
            <dt className="text-xs text-slate-500">{outcome.label}</dt>
            <dd className="mt-0.5 flex items-baseline gap-2">
              <span className="text-lg font-semibold text-slate-900">
                <FlashValue value={formatNumber(outcome.total)} />
              </span>
              <span className="text-xs text-slate-500">{formatPercent(ofSent(outcome.total), 0)} of sent</span>
              {outcome.live > 0 && <span className="text-xs font-medium text-brand-700">+{outcome.live} live</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
