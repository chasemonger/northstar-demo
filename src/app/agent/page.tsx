import PageHeader from "@/components/PageHeader";
import Placeholder from "@/components/Placeholder";

export default function AgentPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Agent desktop"
        title="Escalated conversations"
        description="When Nova hands off, the agent gets the full transcript, an AI summary, the member snapshot, and suggested replies — no re-asking the member."
      />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Queue</h2>
          <Placeholder label="No escalations yet" className="mt-3 h-64" />
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <Placeholder label="Transcript" className="h-72 md:col-span-2" />
          <Placeholder label="AI summary" className="h-40" />
          <Placeholder label="Member snapshot" className="h-40" />
          <Placeholder label="Suggested replies" className="h-32 md:col-span-2" />
        </section>
      </div>
    </div>
  );
}
