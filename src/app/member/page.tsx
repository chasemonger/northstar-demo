import PageHeader from "@/components/PageHeader";

export default function MemberPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Member view"
        title="Chat with Nova"
        description="This is what a Northstar member sees on their phone. Nova verifies identity, answers routine questions, and hands off to a person when it should."
      />

      <div className="flex justify-center">
        {/* Phone frame — the chat UI will live inside this. */}
        <div className="flex h-[640px] w-full max-w-[360px] flex-col overflow-hidden rounded-[2.5rem] border-[10px] border-slate-900 bg-white shadow-xl">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-brand-700 px-4 py-3 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
              N
            </div>
            <div>
              <p className="text-sm font-semibold">Nova</p>
              <p className="text-xs text-brand-100">Northstar Health Plan assistant</p>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-3 bg-slate-50 p-4">
            <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm">
              Hi! I&apos;m Nova. Chat is coming in the next step.
            </div>
          </div>

          <div className="border-t border-slate-100 p-3">
            <div className="rounded-full bg-slate-100 px-4 py-2.5 text-sm text-slate-400">
              Type a message…
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
