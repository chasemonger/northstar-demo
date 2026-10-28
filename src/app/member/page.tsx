import PageHeader from "@/components/PageHeader";
import MemberChat from "@/components/chat/MemberChat";

export default function MemberPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Member view"
        title="Chat with Nova"
        description="This is what a Northstar member sees on their phone. Nova verifies identity, handles routine requests, and hands off to a person when it should."
      />
      <MemberChat />
    </div>
  );
}
