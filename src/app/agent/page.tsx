import AgentDesktop from "@/components/agent/AgentDesktop";
import PageHeader from "@/components/PageHeader";

export default function AgentPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Agent desktop"
        title="Escalated conversations"
        description="When Nova hands off, the agent gets the full transcript, Nova's summary, the member snapshot, and suggested replies — no re-asking the member."
      />
      <AgentDesktop />
    </div>
  );
}
