// Small display helpers shared by the member chat and agent desktop.

// Dates of birth typed by the member shouldn't appear on a screen-shared demo.
export function maskDates(text: string): string {
  return text
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g, "••/••/••••")
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, "••/••/••••");
}

// "just now", "4 min ago", "2 hr ago"
export function timeAgo(iso: string, now: number): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr ago`;
}
