"use client";

// Starts the care-gap outreach (Nova texts the member first) and opens the member view.
import { useRouter } from "next/navigation";
import { startOutreachConversation } from "@/lib/demo-store";

export default function SendOutreachButton() {
  const router = useRouter();

  function handleClick() {
    startOutreachConversation();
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
