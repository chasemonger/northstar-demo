"use client";

// Sets up the handoff demo in one click: the member view opens in its own phone-sized
// window, and this window goes to the agent desktop. Same browser, so they share the store.
import { useRouter } from "next/navigation";

export default function OpenSideBySideButton() {
  const router = useRouter();

  function handleClick() {
    // Same named window as the outreach button, so it's reused instead of piling up.
    const opened = window.open("/member", "northstar-member", "popup,width=480,height=900");
    // Popup blocked: just go to the member view.
    router.push(opened ? "/agent" : "/member");
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-800"
    >
      Open both windows
    </button>
  );
}
