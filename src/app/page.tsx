import Link from "next/link";
import OpenSideBySideButton from "@/components/OpenSideBySideButton";
import ResetDemoButton from "@/components/ResetDemoButton";
import SendOutreachButton from "@/components/SendOutreachButton";

// The guided tour: what Northstar's problem is, then three things to try and exactly what to type.
type Step = { type: string; note?: string } | { action: string };

const SCENARIOS: {
  title: string;
  tag: string;
  tagStyle: string;
  steps: Step[];
  result: string;
  start: "chat" | "outreach";
}[] = [
  {
    title: "Replace a lost ID card",
    tag: "Resolved by AI",
    tagStyle: "bg-emerald-50 text-emerald-700",
    steps: [
      { type: "I lost my insurance card" },
      { type: "NSH-100101", note: "member ID" },
      { type: "04/12/1991", note: "date of birth" },
      { type: "yes", note: "address is right" },
    ],
    result: "Nova verifies identity, confirms the mailing address, and gives a confirmation number. No human needed.",
    start: "chat",
  },
  {
    title: "Ask a clinical question",
    tag: "Handed to a person",
    tagStyle: "bg-teal-50 text-teal-700",
    steps: [
      { type: "Should I stop taking my blood pressure medication?" },
      { type: "NSH-100101", note: "member ID" },
      { type: "04/12/1991", note: "date of birth" },
    ],
    result:
      "Nova won't give medical advice. It verifies the member, then hands off, so the agent starts with their record, an AI summary, and suggested replies. Try \"I don't have my ID\" too.",
    start: "chat",
  },
  {
    title: "Answer a care-gap text",
    tag: "Proactive outreach",
    tagStyle: "bg-brand-50 text-brand-700",
    steps: [
      { action: "Click Send care-gap outreach" },
      { type: "02/18/1967", note: "Linda's date of birth" },
    ],
    result:
      "Nova texts first, without saying which screening until the member confirms who they are, then finds in-network clinics nearby. Try STOP too.",
    start: "outreach",
  },
];

const SCREENS = [
  { href: "/member", title: "Member view", description: "The member's phone, chatting with Nova." },
  { href: "/agent", title: "Agent desktop", description: "Escalations with AI summary and suggested replies." },
  { href: "/dashboard", title: "Leader dashboard", description: "Containment, hours saved, and an ROI calculator." },
];

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-brand-900 px-6 py-10 text-white sm:px-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-200">AI contact center demo</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
          Northstar&apos;s phone queue is full of calls an AI could handle.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-brand-100 sm:text-lg">
          Northstar Health Plan (fictional) has ~400K Medicaid and ACA members and ~110 agents, at $6–8 a call. Most
          calls are routine: ID cards, benefits, reminders. Meet Nova, an AI assistant that resolves those and hands
          the hard ones to a person, with context.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Try it: three scenarios, about a minute each</h2>
        <p className="mt-1 text-sm text-slate-600">
          Open the member chat and type what&apos;s shown. Each one also moves the numbers on the dashboard.
        </p>

        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {SCENARIOS.map((scenario, index) => (
            <li key={scenario.title} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${scenario.tagStyle}`}>{scenario.tag}</span>
              </div>
              <h3 className="mt-3 font-semibold text-slate-900">{scenario.title}</h3>

              <ul className="mt-3 space-y-1.5">
                {scenario.steps.map((step, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    {"type" in step ? (
                      <>
                        <span className="text-slate-500">Type</span>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">{step.type}</code>
                        {step.note && <span className="text-xs text-slate-400">{step.note}</span>}
                      </>
                    ) : (
                      <span className="text-slate-700">{step.action}</span>
                    )}
                  </li>
                ))}
              </ul>

              <p className="mt-3 flex-1 text-sm text-slate-600">{scenario.result}</p>

              <div className="mt-4">
                {scenario.start === "outreach" ? (
                  <SendOutreachButton />
                ) : (
                  <Link
                    href="/member"
                    className="inline-block rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    Open member chat
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-3 text-xs text-slate-500">
          Replies come from Claude. If it&apos;s unavailable, a scripted demo mode takes over, and the chat header says
          which one is answering.
        </p>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50 p-6">
        <div className="max-w-2xl">
          <h2 className="font-semibold text-slate-900">Best seen side by side</h2>
          <p className="mt-1 text-sm text-slate-600">
            Put <span className="font-medium text-slate-800">/member</span> and{" "}
            <span className="font-medium text-slate-800">/agent</span> in two windows of the same browser. Escalate in
            the chat and it lands in the agent queue; reply as the agent and it shows up on the member&apos;s phone.
          </p>
          <p className="mt-2 text-xs text-slate-500 lg:hidden">On a phone? The agent desktop works best on a computer.</p>
        </div>
        <div className="hidden lg:block">
          <OpenSideBySideButton />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Or go straight to a screen</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {SCREENS.map((screen) => (
            <Link
              key={screen.href}
              href={screen.href}
              className="group rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm transition hover:border-brand-300 hover:shadow-md"
            >
              <p className="font-medium text-slate-900 group-hover:text-brand-700">{screen.title} →</p>
              <p className="mt-0.5 text-sm text-slate-600">{screen.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="font-semibold text-slate-900">Reset demo</h2>
          <p className="text-sm text-slate-600">
            Clears all conversations and restores the sample agent queue, in every open window.
          </p>
        </div>
        <ResetDemoButton />
      </section>
    </div>
  );
}
