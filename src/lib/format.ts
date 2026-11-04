// Small display helpers shared by the screens.

// Dates of birth typed by the member shouldn't appear on a screen-shared demo.
export function maskDates(text: string): string {
  return text
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g, "••/••/••••")
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, "••/••/••••");
}

// "just now", "4 min ago", "2 hr ago", "3 days ago"
export function timeAgo(iso: string, now: number): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

// 4812 -> "4,812"
export function formatNumber(value: number, maximumFractionDigits = 0): string {
  return value.toLocaleString("en-US", { maximumFractionDigits });
}

// 0.6401 -> "64.0%"
export function formatPercent(fraction: number, fractionDigits = 1): string {
  return `${(fraction * 100).toFixed(fractionDigits)}%`;
}

// 2241000 -> "$2,241,000"; 0.05 -> "$0.05"
export function formatCurrency(value: number, fractionDigits = 0): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

// 2241000 -> "$2.24M"
export function formatCompactCurrency(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });
}
