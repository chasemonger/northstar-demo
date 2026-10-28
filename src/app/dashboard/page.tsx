import PageHeader from "@/components/PageHeader";
import Placeholder from "@/components/Placeholder";

const METRICS = ["Containment rate", "Conversations handled", "Agent hours saved", "Escalations"];

export default function DashboardPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Leader dashboard"
        title="Contact center impact"
        description="How much routine volume Nova is absorbing, why conversations escalate, and what it's worth to Northstar."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {METRICS.map((metric) => (
          <div key={metric} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{metric}</p>
            <p className="mt-1 text-3xl font-semibold text-slate-300">—</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Placeholder label="Escalations by reason" className="h-72" />
        <Placeholder label="ROI calculator" className="h-72" />
      </div>
    </div>
  );
}
