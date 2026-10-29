"use client";

// Starts the care-gap outreach (Nova texts the member first) and opens the member view.
// On the dashboard, the member view opens in its own phone-sized window so the dashboard
// stays on screen and the funnel can be watched filling in.
import { useRouter } from "next/navigation";
import { startOutreachConversation } from "@/lib/demo-store";

export default function SendOutreachButton({ openInNewWindow = false }: { openInNewWindow?: boolean }) {
  const router = useRouter();

  function handleClick() {
    startOutreachConversation();
    if (openInNewWindow) {
      // A named window: clicking again reuses it instead of piling up windows.
      const opened = window.open("/member", "northstar-member", "popup,width=480,height=900");
      if (opened) return;
      // Popup blocked: fall back to the normal behavior.
    }
    router.push("/member");
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-800"
    >
      Send care-gap outreach
    </button>
  );
}
