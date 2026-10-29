"use client";

// A labeled number input with an optional $ prefix, unit suffix, and slider.
// It keeps the typed text separately from the number, so typing "0." or "1,2"
// isn't reformatted mid-keystroke; it tidies up (adds commas) when you leave the field.
import { useState } from "react";
import { formatNumber } from "@/lib/format";

export default function NumberField({
  label,
  hint,
  value,
  onChange,
  prefix,
  suffix,
  decimals = 0,
  min = 0,
  max,
  slider = false,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  min?: number;
  max?: number;
  slider?: boolean;
}) {
  const format = (n: number) => formatNumber(n, decimals);
  const [draft, setDraft] = useState(format(value));
  const [lastValue, setLastValue] = useState(value);

  // The value changed from outside (slider, "Reset to defaults"): show it.
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(format(value));
  }

  function clamp(n: number) {
    return Math.min(Math.max(n, min), max ?? Infinity);
  }

  function handleType(text: string) {
    setDraft(text);
    const n = Number(text.replace(/[,$\s]/g, ""));
    if (text.trim() !== "" && Number.isFinite(n)) {
      const next = clamp(n);
      setLastValue(next); // we already show what they typed; don't reformat it
      onChange(next);
    }
  }

  const id = `roi-${label.toLowerCase().replace(/\W+/g, "-")}`;

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="mt-1 flex items-center rounded-lg border border-slate-300 bg-white px-3 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
        {prefix && <span className="mr-1 text-sm text-slate-500">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(e) => handleType(e.target.value)}
          onBlur={() => setDraft(format(value))}
          className="w-full min-w-0 bg-transparent py-2 text-sm font-medium tabular-nums text-slate-900 outline-none"
        />
        {suffix && <span className="ml-2 shrink-0 text-sm text-slate-500">{suffix}</span>}
      </div>
      {slider && (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="mt-2 w-full accent-brand-600"
        />
      )}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
