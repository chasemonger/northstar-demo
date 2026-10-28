// Dashed box marking where a real feature will go. Temporary — removed as screens get built.
export default function Placeholder({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-400 ${className}`}
    >
      {label}
    </div>
  );
}
