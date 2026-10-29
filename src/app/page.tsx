import Link from "next/link";
import ResetDemoButton from "@/components/ResetDemoButton";
import SendOutreachButton from "@/components/SendOutreachButton";
import { CARE_GAP_CAMPAIGN } from "@/lib/outreach";

const SCREENS = [
  {
    href: "/member",
    title: "Member view",
    description:
      "A member texts Nova, Northstar's AI assistant, to get an ID card, check benefits, or find a provider.",
    cta: "Open member chat",
  },
  {
    href: "/agent",
    title: "Agent desktop",
    description:
      "When Nova hands off, the agent sees the transcript, an AI summary, and suggested replies.",
    cta: "Open agent desktop",
  },
  {
    href: "/dashboard",
    title: "Leader dashboard",
    description:
      "Containment, hours saved, escalation reasons, and an ROI calculator for the business case.",
    cta: "Open dashboard",
  },
];

const PLAN_FACTS = [
  { value: "~400K", label: "Medicaid + ACA members" },
  { value: "~110", label: "contact center agents" },
  { value: "$6–8", label: "cost per call today" },
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="rounded-2xl bg-brand-900 px-6 py-12 text-white sm:px-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-200">
          AI contact center for Northstar Health Plan
        </p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Routine contacts resolved by AI. Complex ones handed to people — with context.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-brand-100">
          ID cards, benefits questions, and care-gap reminders clog Northstar&apos;s phone queue.
          Nova handles them end to end, and escalates clinical or frustrated members to an agent
          who already knows the story.
        </p>

        <dl className="mt-8 grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-3">
          {PLAN_FACTS.map((fact) => (
            <div key={fact.label} className="rounded-xl bg-white/10 px-4 py-3">
              <dt className="text-sm text-brand-200">{fact.label}</dt>
              <dd className="text-2xl font-semibold">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Walk through the demo</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {SCREENS.map((screen) => (
            <Link
              key={screen.href}
              href={screen.href}
              className="group rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-300 hover:shadow-md"
            >
              <h3 className="font-semibold text-slate-900">{screen.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{screen.description}</p>
              <p className="mt-4 text-sm font-medium text-brand-600 group-hover:text-brand-700">
                {screen.cta} →
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50 p-6">
        <div className="max-w-2xl">
          <h2 className="font-semibold text-slate-900">Proactive outreach</h2>
          <p className="mt-1 text-sm text-slate-600">
            Nova texts {CARE_GAP_CAMPAIGN.recipientLabel}, a synthetic member who is overdue for a colorectal
            screening. The first text has no health details (it could show on a lock screen). After the member
            confirms their date of birth, Nova explains the screening and finds in-network clinics nearby.
          </p>
        </div>
        <SendOutreachButton />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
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
