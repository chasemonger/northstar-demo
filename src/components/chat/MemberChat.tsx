"use client";

// The member chat screen: a phone frame with the conversation, plus a presenter panel
// with shortcuts for live demos. Talks only to /api/chat — it doesn't know or care
// whether replies come from the scripted responder or Claude.
import { useEffect, useRef, useState } from "react";
import {
  INITIAL_STATE,
  NOVA_GREETING,
  type ChatMessage,
  type ConversationState,
  type ResponderMode,
  type ResponderResult,
} from "@/lib/responder/types";

const INITIAL_MESSAGES: ChatMessage[] = [{ role: "nova", text: NOVA_GREETING }];

const QUICK_STARTS = [
  { label: "ID card (happy path)", text: "Hi, I lost my insurance card and need a new one." },
  { label: "Clinical question (escalation)", text: "Should I stop taking my blood pressure medication?" },
  { label: "Ask for a human", text: "Can I talk to a real person?" },
];

const TEST_MEMBER = { name: "Dana Whitfield", memberId: "NSH-100101", dateOfBirth: "04/12/1991" };

const ESCALATION_LABELS: Record<string, string> = {
  clinical_question: "Clinical question",
  requested_human: "Asked for a human",
  failed_verification: "Couldn't verify identity",
  address_change: "Address change",
};

export default function MemberChat() {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [state, setState] = useState<ConversationState>(INITIAL_STATE);
  const [mode, setMode] = useState<ResponderMode | null>(null);
  const [input, setInput] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isWaiting]);

  // Sends a member message on top of the given conversation (defaults to the current one).
  async function send(text: string, baseMessages = messages, baseState = state) {
    const trimmed = text.trim();
    if (!trimmed || isWaiting) return;

    const nextMessages: ChatMessage[] = [...baseMessages, { role: "member", text: trimmed }];
    setMessages(nextMessages);
    setState(baseState);
    setInput("");
    setError(null);
    setIsWaiting(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages, state: baseState }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Something went wrong.");

      const result = data as ResponderResult;
      setMessages([...nextMessages, { role: "nova", text: result.reply }]);
      setState(result.state);
      setMode(result.mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsWaiting(false);
    }
  }

  function startOver() {
    setMessages(INITIAL_MESSAGES);
    setState(INITIAL_STATE);
    setInput("");
    setError(null);
  }

  // Quick starts always begin a fresh conversation.
  function quickStart(text: string) {
    send(text, INITIAL_MESSAGES, INITIAL_STATE);
  }

  const isActive = state.status === "active";

  return (
    <div className="flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center">
      {/* Phone frame */}
      <div className="flex h-[680px] w-full max-w-[380px] flex-col overflow-hidden rounded-[2.5rem] border-[10px] border-slate-900 bg-white shadow-xl">
        <div className="flex items-center gap-3 bg-brand-700 px-4 py-3 text-white">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
            N
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">Nova</p>
            <p className="text-xs text-brand-100">Northstar Health Plan assistant</p>
          </div>
          {mode === "demo" && (
            <span
              title="Replies are scripted (no AI model connected)"
              className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-brand-100"
            >
              Demo mode
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-slate-50 p-4">
          {messages.map((message, index) => (
            <MessageBubble key={index} message={message} />
          ))}
          {isWaiting && <TypingIndicator />}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}
          <div ref={bottomRef} />
        </div>

        {isActive ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
            className="flex gap-2 border-t border-slate-100 p-3"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type a message…"
              maxLength={1000}
              disabled={isWaiting}
              className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-sm outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-brand-300 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isWaiting || !input.trim()}
              className="rounded-full bg-brand-700 px-4 text-sm font-medium text-white transition hover:bg-brand-800 disabled:bg-slate-300"
            >
              Send
            </button>
          </form>
        ) : (
          <EndBanner state={state} onStartOver={startOver} />
        )}
      </div>

      {/* Presenter panel — outside the phone, for running the demo live */}
      <aside className="w-full max-w-sm space-y-4">
        <PanelCard title="Try a scenario">
          <div className="flex flex-col gap-2">
            {QUICK_STARTS.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => quickStart(q.text)}
                disabled={isWaiting}
                className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
              >
                <span className="block font-medium text-slate-900">{q.label}</span>
                <span className="block text-xs text-slate-500">&ldquo;{q.text}&rdquo;</span>
              </button>
            ))}
          </div>
        </PanelCard>

        <PanelCard title="Test member">
          <p className="text-sm text-slate-700">{TEST_MEMBER.name}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[TEST_MEMBER.memberId, TEST_MEMBER.dateOfBirth].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => send(value)}
                disabled={isWaiting || !isActive}
                title="Send this in the chat"
                className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
              >
                {value}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Click a value to send it in the chat.</p>
        </PanelCard>

        <PanelCard title="Behind the scenes">
          <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium capitalize text-slate-900">{state.status}</dd>
            <dt className="text-slate-500">Identity verified</dt>
            <dd className="font-medium text-slate-900">{state.verifiedMemberId ?? "No"}</dd>
            <dt className="text-slate-500">Failed attempts</dt>
            <dd className="font-medium text-slate-900">{state.failedVerifications}</dd>
            {state.escalation && (
              <>
                <dt className="text-slate-500">Escalation reason</dt>
                <dd className="font-medium text-slate-900">
                  {ESCALATION_LABELS[state.escalation.reason]}
                </dd>
              </>
            )}
          </dl>
          <button
            type="button"
            onClick={startOver}
            className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Start over
          </button>
        </PanelCard>
      </aside>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isMember = message.role === "member";
  return (
    <div
      className={`max-w-[80%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
        isMember
          ? "self-end rounded-tr-sm bg-brand-600 text-white"
          : "self-start rounded-tl-sm bg-white text-slate-700"
      }`}
    >
      {message.text}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-1 self-start rounded-2xl rounded-tl-sm bg-white px-4 py-3 shadow-sm" aria-label="Nova is typing">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
}

function EndBanner({ state, onStartOver }: { state: ConversationState; onStartOver: () => void }) {
  const escalated = state.status === "escalated";
  return (
    <div
      className={`border-t p-4 text-center ${
        escalated ? "border-amber-100 bg-amber-50" : "border-emerald-100 bg-emerald-50"
      }`}
    >
      <p className={`flex items-center justify-center gap-2 text-sm font-medium ${escalated ? "text-amber-800" : "text-emerald-800"}`}>
        {escalated && <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />}
        {escalated ? "Connecting you to an agent…" : "Conversation complete"}
      </p>
      <button
        type="button"
        onClick={onStartOver}
        className="mt-1 text-xs font-medium text-slate-600 underline-offset-2 hover:underline"
      >
        Start a new conversation
      </button>
    </div>
  );
}

function PanelCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </section>
  );
}
