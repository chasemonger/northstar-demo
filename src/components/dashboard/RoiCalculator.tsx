// The business case. Inputs on the left, results on the right, and underneath, every
// step of the math written out with the current numbers, so a CFO can check how the
// result was built instead of trusting a black box. Formulas live in lib/roi.ts.
import { formatCompactCurrency, formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { calculateRoi, CURRENT_AGENTS, DEFAULT_ROI_INPUTS, type RoiInputs } from "@/lib/roi";
import Card from "./Card";
import NumberField from "./NumberField";

export default function RoiCalculator({
  inputs,
  onChange,
  pilotContainmentRate,
}: {
  inputs: RoiInputs;
  onChange: (inputs: RoiInputs) => void;
  pilotContainmentRate: number | null;
}) {
  const r = calculateRoi(inputs);
  const set = (key: keyof RoiInputs) => (value: number) => onChange({ ...inputs, [key]: value });
  const isDefault = (Object.keys(inputs) as (keyof RoiInputs)[]).every((k) => inputs[k] === DEFAULT_ROI_INPUTS[k]);

  const steps = [
    {
      label: "Routine contacts",
      formula: `${formatNumber(inputs.annualContacts)} contacts × ${inputs.routinePercent}% routine`,
      result: formatNumber(r.routineContacts),
    },
    {
      label: "Contained by Nova",
      formula: `${formatNumber(r.routineContacts)} routine × ${inputs.containmentPercent}% containment`,
      result: formatNumber(r.containedContacts),
    },
    {
      label: "Gross savings",
      formula: `${formatNumber(r.containedContacts)} contained × ${formatCurrency(inputs.costPerContact, 2)} per agent-handled contact`,
      result: formatCurrency(r.grossSavings),
    },
    {
      label: "AI cost",
      formula: `${formatNumber(r.routineContacts)} conversations Nova handles × ${formatCurrency(inputs.aiCostPerConversation, 2)}`,
      result: `− ${formatCurrency(r.aiCost)}`,
    },
    {
      label: "Net annual savings",
      formula: `${formatCurrency(r.grossSavings)} gross − ${formatCurrency(r.aiCost)} AI cost`,
      result: formatCurrency(r.netSavings),
      emphasis: true,
    },
    {
      label: "Agent hours freed",
      formula: `${formatNumber(r.containedContacts)} contained × ${inputs.handleMinutes} min ÷ 60`,
      result: `${formatNumber(r.agentHoursFreed)} hrs`,
    },
    {
      label: "FTEs freed",
      formula: `${formatNumber(r.agentHoursFreed)} hrs ÷ ${formatNumber(inputs.productiveHoursPerFte)} productive hrs per FTE`,
      result: `${formatNumber(r.ftesFreed, 1)} FTEs`,
    },
  ];

  return (
    <Card
      title="ROI calculator"
      description="Annual impact for Northstar. Change any input; every number below updates."
      className="mt-6"
      action={
        !isDefault && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_ROI_INPUTS)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Reset to defaults
          </button>
        )
      }
    >
      <div className="grid gap-8 lg:grid-cols-5">
        {/* Inputs */}
        <div className="grid content-start gap-5 sm:grid-cols-2 lg:col-span-2">
          <div className="sm:col-span-2">
            <NumberField
              label="Annual contact volume"
              value={inputs.annualContacts}
              onChange={set("annualContacts")}
              suffix="contacts"
            />
          </div>
          <NumberField
            label="Routine share"
            hint="ID cards, benefits, refills, care gaps"
            value={inputs.routinePercent}
            onChange={set("routinePercent")}
            suffix="%"
            max={100}
            slider
          />
          <NumberField
            label="Expected containment"
            hint={
              pilotContainmentRate === null
                ? "Of routine contacts"
                : `Of routine contacts · pilot: ${formatPercent(pilotContainmentRate, 0)} of all chats`
            }
            value={inputs.containmentPercent}
            onChange={set("containmentPercent")}
            suffix="%"
            max={100}
            slider
          />
          <NumberField
            label="Cost per agent-handled contact"
            hint="Fully loaded"
            value={inputs.costPerContact}
            onChange={set("costPerContact")}
            prefix="$"
            decimals={2}
          />
          <NumberField
            label="Average handle time"
            hint="Talk + hold + after-call work"
            value={inputs.handleMinutes}
            onChange={set("handleMinutes")}
            suffix="min"
            decimals={1}
          />
          <NumberField
            label="AI cost per conversation"
            hint="Charged on every routine contact, contained or not"
            value={inputs.aiCostPerConversation}
            onChange={set("aiCostPerConversation")}
            prefix="$"
            decimals={2}
          />
          <NumberField
            label="Productive hours per FTE"
            hint="2,080 paid hours less ~20% shrinkage"
            value={inputs.productiveHoursPerFte}
            onChange={set("productiveHoursPerFte")}
            suffix="hrs / yr"
            min={1}
          />
        </div>

        {/* Results */}
        <div className="lg:col-span-3">
          <div className="rounded-xl bg-brand-900 p-6 text-white">
            <p className="text-sm font-medium text-brand-200">Net annual savings</p>
            <p className="mt-1 text-5xl font-semibold tracking-tight sm:text-6xl">{formatCompactCurrency(r.netSavings)}</p>
            <p className="mt-2 text-sm text-brand-100">
              {formatCurrency(r.netSavings)} a year after AI costs, plus {formatNumber(r.ftesFreed, 1)} FTEs of agent
              time freed for complex members.
            </p>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <ResultStat
              label="Contacts contained"
              value={formatNumber(r.containedContacts)}
              note={`${formatPercent(inputs.annualContacts ? r.containedContacts / inputs.annualContacts : 0, 0)} of all contacts`}
            />
            <ResultStat label="Gross savings" value={formatCompactCurrency(r.grossSavings)} note="Before AI cost" />
            <ResultStat label="AI cost" value={formatCompactCurrency(r.aiCost)} note="All routine conversations" />
            <ResultStat
              label="Agent hours freed"
              value={formatNumber(r.agentHoursFreed)}
              note={`≈ ${formatNumber(r.ftesFreed, 1)} FTEs`}
            />
          </dl>

          <SanityCheck impliedFtes={r.impliedFtes} ftesFreed={r.ftesFreed} />
        </div>
      </div>

      {/* The math, written out */}
      <div className="mt-8 border-t border-slate-100 pt-6">
        <h3 className="text-sm font-semibold text-slate-900">How this number is built</h3>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {steps.map((step) => (
              <tr key={step.label} className={step.emphasis ? "bg-brand-50" : "border-b border-slate-100"}>
                <th scope="row" className="py-2 pl-2 pr-4 text-left font-medium text-slate-700 md:whitespace-nowrap">
                  {step.label}
                  {/* On narrow screens the formula sits under the label instead of in its own column. */}
                  <span className="mt-0.5 block text-xs font-normal text-slate-500 md:hidden">{step.formula}</span>
                </th>
                <td className="hidden py-2 pr-4 text-slate-500 md:table-cell">{step.formula}</td>
                <td
                  className={`py-2 pr-2 text-right tabular-nums whitespace-nowrap ${
                    step.emphasis ? "font-semibold text-slate-900" : "text-slate-900"
                  }`}
                >
                  {step.result}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="mt-4 grid gap-x-8 gap-y-1.5 text-xs text-slate-500 md:grid-cols-2">
          <li>• Cost per contact is fully loaded (wages, benefits, telephony, overhead): an average, not a marginal cost.</li>
          <li>• Savings come from absorbing growth and attrition and moving agents to complex work, not layoffs.</li>
          <li>• AI cost is charged on every routine conversation Nova handles, including ones it escalates.</li>
          <li>• Dollars come from cost per contact; handle time drives only the hours and FTEs freed.</li>
          <li>• Excludes implementation, licensing, and change-management costs.</li>
        </ul>
      </div>
    </Card>
  );
}

function ResultStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{value}</dd>
      <p className="text-xs text-slate-500">{note}</p>
    </div>
  );
}

// Do the inputs describe a contact center Northstar's size? If 1.2M contacts at 8 minutes
// would take 300 agents, the savings number isn't credible, and a contact center leader would notice.
function SanityCheck({ impliedFtes, ftesFreed }: { impliedFtes: number; ftesFreed: number }) {
  const ratio = impliedFtes / CURRENT_AGENTS;
  const status =
    ratio > 1
      ? { ok: false, text: `That's more agents than Northstar has. Check the volume or handle time.` }
      : ratio < 0.5
        ? { ok: false, text: `That's well under Northstar's team. Check the volume or handle time.` }
        : {
            ok: true,
            text: `Reconciles: handle time fills ${formatPercent(ratio, 0)} of agent capacity; the rest covers other channels, back-office work, and peaks.`,
          };

  return (
    <div className="mt-4 rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">Sanity check: implied agent FTEs for this volume</p>
        <p className="text-sm text-slate-900">
          <span className="font-semibold">{formatNumber(impliedFtes)}</span>
          <span className="text-slate-500"> needed vs. ~{CURRENT_AGENTS} on staff</span>
        </p>
      </div>

      {/* Meter: implied FTEs against current staff (the full track). */}
      <div className="mt-2 h-2 rounded-full bg-brand-50">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${status.ok ? "bg-brand-500" : "bg-amber-500"}`}
          style={{ width: `${Math.min(ratio, 1) * 100}%` }}
        />
      </div>

      <p className={`mt-2 flex items-start gap-1.5 text-xs ${status.ok ? "text-slate-600" : "text-amber-800"}`}>
        <span aria-hidden="true">{status.ok ? "✓" : "⚠"}</span>
        <span>
          <span className="sr-only">{status.ok ? "OK: " : "Warning: "}</span>
          {status.text} Nova would free {formatNumber(ftesFreed, 1)} of them.
        </span>
      </p>
    </div>
  );
}
