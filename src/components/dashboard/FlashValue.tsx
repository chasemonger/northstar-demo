"use client";

// Shows a value and briefly highlights it whenever it changes, so live demo activity
// visibly moves the dashboard. The first render doesn't flash.
import { useState } from "react";

export default function FlashValue({ value }: { value: string }) {
  const [previous, setPrevious] = useState(value);
  const [flashCount, setFlashCount] = useState(0);

  // React's "adjust state when a prop changes" pattern: compare during render.
  if (value !== previous) {
    setPrevious(value);
    setFlashCount((n) => n + 1);
  }

  return (
    // A new key re-mounts the span, which restarts the CSS animation.
    <span key={flashCount} className={`-mx-1 rounded-md px-1 ${flashCount > 0 ? "animate-flash" : ""}`}>
      {value}
    </span>
  );
}
