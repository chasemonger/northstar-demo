"use client";

// Clears the shared demo store back to the seeded queue. Every open window updates.
import { useState } from "react";
import { resetDemo } from "@/lib/demo-store";

export default function ResetDemoButton() {
  const [justReset, setJustReset] = useState(false);

  function handleClick() {
    resetDemo();
    setJustReset(true);
    setTimeout(() => setJustReset(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
        justReset ? "bg-emerald-600 text-white" : "bg-brand-700 text-white hover:bg-brand-800"
      }`}
    >
      {justReset ? "Demo reset ✓" : "Reset demo"}
    </button>
  );
}
