"use client";

// Client component because highlighting the active link needs the current URL,
// which is only available in the browser via usePathname().
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_LINKS: { href: string; label: string; shortLabel?: string }[] = [
  { href: "/", label: "Home" },
  { href: "/member", label: "Member" },
  { href: "/agent", label: "Agent Desktop", shortLabel: "Agent" }, // short label so the nav fits on a phone
  { href: "/dashboard", label: "Dashboard" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export default function Header() {
  const pathname = usePathname();

  return (
    // Sticky from tablet width up; on a phone it scrolls away so it doesn't eat the screen.
    <header className="border-b border-slate-200 bg-white/90 backdrop-blur sm:sticky sm:top-0 sm:z-10">
      {/* Phone: logo + badge on one row, nav on the next. Wider: logo left, nav + badge right. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <NorthstarLogo />
          <span className="text-base font-semibold tracking-tight text-brand-900">
            Northstar<span className="hidden sm:inline"> Health Plan</span>
          </span>
        </Link>

        <div className="contents md:flex md:items-center md:gap-3">
          <nav className="order-last -mx-2 flex w-full items-center gap-1 overflow-x-auto md:order-none md:mx-0 md:w-auto">
            {NAV_LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3 ${
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {link.shortLabel ? (
                    <>
                      <span className="sm:hidden">{link.shortLabel}</span>
                      <span className="hidden sm:inline">{link.label}</span>
                    </>
                  ) : (
                    link.label
                  )}
                </Link>
              );
            })}
          </nav>
          <DemoBadge />
        </div>
      </div>
    </header>
  );
}

// Required on every screen (see CLAUDE.md): make it obvious the data is fake.
function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Demo — synthetic data
    </span>
  );
}

function NorthstarLogo() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700">
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="currentColor" aria-hidden="true">
        <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" />
      </svg>
    </span>
  );
}
