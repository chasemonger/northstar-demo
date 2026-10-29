"use client";

// The leader dashboard. Reads the shared demo store, so it updates the moment
// something happens on /member or /agent in another window.
import { useState } from "react";
import { useDemoStore } from "@/lib/demo-store";
import { BASELINE_LABEL, containmentRate, liveMetrics, withBaseline } from "@/lib/metrics";
import { DEFAULT_ROI_INPUTS } from "@/lib/roi";
import EscalationReasons from "./EscalationReasons";
import KpiTiles from "./KpiTiles";
import LiveSessionStrip from "./LiveSessionStrip";
import OutreachFunnel from "./OutreachFunnel";
import RoiCalculator from "./RoiCalculator";

export default function Dashboard() {
  const data = useDemoStore();
  // Kept here, not in the calculator, because handle time also drives "Agent hours saved" above.
  const [roiInputs, setRoiInputs] = useState(DEFAULT_ROI_INPUTS);

  // Until the browser has loaded the store, show empty tiles (avoids a flash of wrong numbers).
  if (!data) return <div className="h-40 animate-pulse rounded-xl bg-slate-100" />;

  const live = liveMetrics(data);
  const total = withBaseline(live);

  return (
    <div>
      <p className="mb-3 text-xs text-slate-500">
        Totals = {BASELINE_LABEL.toLowerCase()} (synthetic baseline) + this demo session
      </p>
      <KpiTiles total={total} live={live} handleMinutes={roiInputs.handleMinutes} />
      <LiveSessionStrip live={live} handleMinutes={roiInputs.handleMinutes} />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <EscalationReasons total={total} live={live} />
        <OutreachFunnel total={total} live={live} />
      </div>

      <RoiCalculator inputs={roiInputs} onChange={setRoiInputs} pilotContainmentRate={containmentRate(total)} />
    </div>
  );
}
