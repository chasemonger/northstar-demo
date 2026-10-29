// One horizontal bar: label and value on top, bar underneath. Hover (or keyboard focus)
// shows how the number splits between the pilot baseline and this demo session.
import { formatNumber } from "@/lib/format";
import FlashValue from "./FlashValue";

export default function BarRow({
  label,
  total,
  live,
  fraction,
  suffix,
}: {
  label: string;
  total: number;
  live: number;
  fraction: number; // bar width, 0–1
  suffix?: string; // e.g. "38% of sent"
}) {
  return (
    <div tabIndex={0} className="group relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-700">{label}</span>
        <span className="flex items-baseline gap-2">
          {live > 0 && <span className="text-xs font-medium text-brand-700">+{live} live</span>}
          {suffix && <span className="text-xs text-slate-500">{suffix}</span>}
          <span className="font-semibold tabular-nums text-slate-900">
            <FlashValue value={formatNumber(total)} />
          </span>
        </span>
      </div>

      {/* Track (lighter step of the same blue) + bar, anchored left with a rounded end. */}
      <div className="mt-1.5 h-2.5 rounded-r bg-brand-50">
        <div
          className="h-full rounded-r bg-brand-500 transition-[width] duration-700 ease-out"
          style={{ width: `${Math.max(fraction * 100, total > 0 ? 1 : 0)}%` }}
        />
      </div>

      <div className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block group-focus-visible:block">
        {formatNumber(total - live)} pilot baseline + {formatNumber(live)} this session
      </div>
    </div>
  );
}
