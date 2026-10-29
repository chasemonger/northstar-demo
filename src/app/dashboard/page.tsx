import Dashboard from "@/components/dashboard/Dashboard";
import PageHeader from "@/components/PageHeader";

export default function DashboardPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Leader dashboard"
        title="Contact center impact"
        description="How much routine volume Nova is absorbing, why conversations escalate, and what it's worth to Northstar."
      />
      <Dashboard />
    </div>
  );
}
