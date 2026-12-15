"use client";

// The member chat screen: a phone frame with the conversation, plus a presenter panel
// with shortcuts and a live view of what's happening behind the scenes.
// The conversation lives in the shared demo store, so the agent desktop (even in
// another window) sees it, and agent replies show up here in real time.
import { useEffect, useRef, useState } from "react";
import { AGENT_NAME, AGENT_TEAM } from "@/lib/agent-assist/types";
import {
  getConversation,
  recordMemberMessage,
  recordNovaResult,
  sendMemberMessageToAgent,
  startMemberConversation,
  startOutreachConversation,
  useDemoStore,
  type StoredConversation,
  type StoredMessage,
  type TraceTurn,
} from "@/lib/demo-store";
import { maskDates } from "@/lib/format";
import { CARE_GAP_CAMPAIGN } from "@/lib/outreach";
import {
  ESCALATION_LABELS,
  OUTREACH_OUTCOME_LABELS,
  type OutreachOutcome,
  type ChatMessage,
  type FallbackReason,
  type ResponderMode,
  type ResponderResult,
} from "@/lib/responder/types";

const QUICK_STARTS = [
  { label: "ID card (happy path)", text: "Hi, I lost my insurance card and need a new one." },
  { label: "Clinical question (escalation)", text: "Should I stop taking my blood pressure medication?" },
  { label: "Ask for a human", text: "Can I talk to a real person?" },
];

const TEST_MEMBER = { name: "Dana Whitfield", memberId: "NSH-100101", dateOfBirth: "04/12/1991" };
const OUTREACH_MEMBER = { name: "Linda Vang", dateOfBirth: "02/18/1967" }; // the outreach recipient
const OUTREACH_REPLIES = [OUTREACH_MEMBER.dateOfBirth, "STOP", "HELP"];

const OUTCOME_STYLES: Record<OutreachOutcome, string> = {
  no_response: "bg-slate-100 text-slate-700",
  engaged: "bg-brand-50 text-brand-700",
  providers_shown: "bg-emerald-50 text-emerald-700",
  escalated: "bg-amber-50 text-amber-800",
  opted_out: "bg-red-50 text-red-700",
};

const RESPONDER_LABELS: Record<FallbackReason | "live", string> = {
  live: "Claude (live AI)",
  no_api_key: "Scripted — no API key",
  rate_limited: "Scripted — rate limit reached",
  api_error: "Scripted — Claude unavailable",
};

const HANDOFF_LABELS = { waiting: "Waiting for agent", connected: `Connected to ${AGENT_NAME}`, closed: "Agent ended chat" };

export default function MemberChat() {
  const store = useDemoStore();
  const [input, setInput] = useState("");
  const [isWaiting, setIsWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);

  const conversation = store?.conversations.find((c) => c.id === store.currentMemberConversationId);

  // First visit, or after "Reset demo": open a fresh conversation.
  useEffect(() => {
    if (store && !conversation) startMemberConversation();
  }, [store, conversation]);

  // Keep the newest message in view. Scrolls the message pane only, never the whole page.
  const messageCount = conversation?.messages.length ?? 0;
  useEffect(() => {
    const pane = messagesRef.current;
    pane?.scrollTo({ top: pane.scrollHeight, behavior: "smooth" });
  }, [messageCount, isWaiting]);

  if (!store || !conversation) return <LoadingPhone />;

  const handoff = conversation.handoff;
  const outreach = conversation.state.outreach ?? null;
  const withAgent = handoff?.status === "connected";
  const agentJoined = conversation.messages.some((m) => m.role === "agent"); // header stays on the agent after they end the chat
  const canType = conversation.state.status === "active" || withAgent;

  async function sendToNova(conversationId: string, text: string, history: StoredMessage[], state: StoredConversation["state"]) {
    recordMemberMessage(conversationId, text);
    setIsWaiting(true);
    try {
      // Nova only sees the member/Nova part of the conversation.
      const messages: ChatMessage[] = history.flatMap((m) =>
        m.role === "member" || m.role === "nova" ? [{ role: m.role, text: m.text }] : [],
      );
      messages.push({ role: "member", text });

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, state }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
      recordNovaResult(conversationId, text, data as ResponderResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsWaiting(false);
    }
  }

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isWaiting || !conversation) return;
    setInput("");
    setError(null);
    // After handoff, the member is talking to the agent — Nova is out of the loop.
    if (withAgent) sendMemberMessageToAgent(conversation.id, trimmed);
    else sendToNova(conversation.id, trimmed, conversation.messages, conversation.state);
  }

  function startOver() {
    setInput("");
    setError(null);
    startMemberConversation();
  }

  // Quick starts always begin a fresh conversation.
  function quickStart(text: string) {
    setError(null);
    const id = startMemberConversation();
    const fresh = getConversation(id);
    if (fresh) sendToNova(id, text, fresh.messages, fresh.state);
  }

  return (
    <div className="flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center">
      {/* Phone frame. On a real phone, a thinner frame that fits the screen. */}
      <div className="flex h-[min(680px,calc(100dvh-7rem))] w-full max-w-[380px] shrink-0 flex-col overflow-hidden rounded-3xl border-4 border-slate-900 bg-white shadow-xl sm:h-[680px] sm:rounded-[2.5rem] sm:border-[10px]">
        <PhoneHeader withAgent={agentJoined} mode={conversation.mode} isText={!!outreach} />

        <div ref={messagesRef} className="flex flex-1 flex-col gap-3 overflow-y-auto bg-slate-50 p-4">
          {conversation.messages.map((message, index) => (
            <MessageBubble key={index} message={message} />
          ))}
          {isWaiting && <TypingIndicator />}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>

        {canType ? (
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
              placeholder={withAgent ? `Message ${AGENT_NAME}…` : "Type a message…"}
              maxLength={1000}
              // Not disabled while Nova replies: that would drop keyboard focus. send() waits instead.
              className="min-w-0 flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-base outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-brand-300 sm:text-sm"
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
          <EndBanner conversation={conversation} onStartOver={startOver} />
        )}
      </div>

      {/* Presenter panel — outside the phone, for running the demo live */}
      <aside className="w-full max-w-md space-y-4">
        {outreach && (
          <PanelCard title="Outreach campaign">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-slate-500">Campaign</dt>
              <dd className="font-medium text-slate-900">{CARE_GAP_CAMPAIGN.name}</dd>
              <dt className="text-slate-500">Sent to</dt>
              <dd className="font-medium text-slate-900">
                {OUTREACH_MEMBER.name} <span className="font-normal text-slate-500">· {outreach.memberId}</span>
              </dd>
              <dt className="text-slate-500">Outcome</dt>
              <dd>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_STYLES[outreach.outcome]}`}>
                  {OUTREACH_OUTCOME_LABELS[outreach.outcome]}
                </span>
              </dd>
            </dl>
            <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-700">Reply as the member:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {OUTREACH_REPLIES.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => send(value)}
                  disabled={isWaiting || conversation.state.status !== "active"}
                  title="Send this in the chat"
                  className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                >
                  {value}
                </button>
              ))}
            </div>
          </PanelCard>
        )}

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
            <button
              type="button"
              onClick={() => {
                setError(null);
                startOutreachConversation();
              }}
              disabled={isWaiting}
              className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
            >
              <span className="block font-medium text-slate-900">Care-gap outreach (Nova texts first)</span>
              <span className="block text-xs text-slate-500">Sends a screening reminder to {CARE_GAP_CAMPAIGN.recipientLabel}</span>
            </button>
          </div>
          {/* Dana's details would be the wrong person in Linda's outreach chat. */}
          {!outreach && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-sm text-slate-700">
                Test member: <span className="font-medium">{TEST_MEMBER.name}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[TEST_MEMBER.memberId, TEST_MEMBER.dateOfBirth].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => send(value)}
                    disabled={isWaiting || conversation.state.status !== "active"}
                    title="Send this in the chat"
                    className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          )}
        </PanelCard>

        <PanelCard title="Behind the scenes">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-slate-500">Responder</dt>
            <dd className="font-medium text-slate-900">
              {conversation.mode ? RESPONDER_LABELS[conversation.fallbackReason ?? "live"] : "—"}
            </dd>
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium text-slate-900">
              {handoff ? HANDOFF_LABELS[handoff.status] : <span className="capitalize">{conversation.state.status}</span>}
            </dd>
            <dt className="text-slate-500">Identity verified</dt>
            <dd className="font-medium text-slate-900">{conversation.state.verifiedMemberId ?? "No"}</dd>
            <dt className="text-slate-500">Failed attempts</dt>
            <dd className="font-medium text-slate-900">{conversation.state.failedVerifications}</dd>
            {conversation.state.pendingEscalation && (
              <>
                <dt className="text-slate-500">Handoff on hold</dt>
                <dd className="font-medium text-slate-900">
                  {ESCALATION_LABELS[conversation.state.pendingEscalation.reason]}, verifying first
                </dd>
              </>
            )}
            {conversation.state.escalation && (
              <>
                <dt className="text-slate-500">Escalation</dt>
                <dd className="font-medium text-slate-900">{ESCALATION_LABELS[conversation.state.escalation.reason]}</dd>
                <dt className="text-slate-500">Summary</dt>
                <dd className="text-slate-700">{conversation.state.escalation.summary}</dd>
              </>
            )}
          </dl>

          <h3 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Tool calls</h3>
          <ToolTracePanel turns={conversation.trace} />

          <button
            type="button"
            onClick={startOver}
            className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Start over
          </button>
        </PanelCard>
      </aside>
    </div>
  );
}

function PhoneHeader({ withAgent, mode, isText }: { withAgent: boolean; mode: ResponderMode | null; isText: boolean }) {
  return (
    <div className={`flex items-center gap-3 px-4 py-3 text-white ${withAgent ? "bg-teal-700" : "bg-brand-700"}`}>
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
        {withAgent ? AGENT_NAME[0] : "N"}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold">{withAgent ? AGENT_NAME : "Nova"}</p>
        <p className="text-xs text-white/75">
          {withAgent
            ? `Northstar ${AGENT_TEAM} · Human agent`
            : isText
              ? "Northstar Health Plan · Text message"
              : "Northstar Health Plan assistant"}
        </p>
      </div>
      {!withAgent && mode && <ModeTag mode={mode} />}
    </div>
  );
}

function ModeTag({ mode }: { mode: ResponderMode }) {
  const live = mode === "live";
  return (
    <span
      title={live ? "Replies are generated by Claude" : "Replies are scripted (Claude not in use)"}
      className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-brand-100"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-400" : "bg-amber-400"}`} />
      {live ? "Live AI" : "Demo mode"}
    </span>
  );
}

const TRACE_MODE_LABELS: Record<ResponderMode, { label: string; tone: string }> = {
  live: { label: "Claude", tone: "text-emerald-600" },
  demo: { label: "Script", tone: "text-amber-600" },
  rule: { label: "Rule", tone: "text-slate-500" },
};

// Newest message first, each with the tool calls made to answer it.
function ToolTracePanel({ turns }: { turns: TraceTurn[] }) {
  if (turns.length === 0) {
    return <p className="text-sm text-slate-400">Send a message to see Nova&apos;s tool calls.</p>;
  }
  return (
    <ol className="max-h-80 space-y-3 overflow-y-auto pr-1">
      {turns
        .map((turn, index) => ({ turn, number: index + 1 }))
        .reverse()
        .map(({ turn, number }) => (
          <li key={number} className="rounded-lg bg-slate-50 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">#{number}</span>{" "}
                &ldquo;{maskDates(turn.memberText).slice(0, 60)}
                {turn.memberText.length > 60 ? "…" : ""}&rdquo;
              </p>
              <span className={`shrink-0 text-[10px] font-medium uppercase ${TRACE_MODE_LABELS[turn.mode].tone}`}>
                {TRACE_MODE_LABELS[turn.mode].label}
              </span>
            </div>
            {turn.calls.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-400">No tools called</p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {turn.calls.map((call, i) => (
                  <li key={i} className="font-mono text-[11px] leading-snug">
                    <span className="text-brand-700">{call.tool}</span>
                    <span className="text-slate-500">
                      (
                      {Object.entries(call.input)
                        .map(([key, value]) => `${key}: "${value}"`)
                        .join(", ")}
                      )
                    </span>
                    <span className={`block pl-3 ${call.ok ? "text-emerald-700" : "text-amber-700"}`}>
                      {call.ok ? "✓" : "✕"} {call.summary}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
    </ol>
  );
}

function MessageBubble({ message }: { message: StoredMessage }) {
  if (message.role === "event") {
    return <p className="self-center text-xs text-slate-400">{message.text}</p>;
  }
  if (message.role === "agent") {
    return (
      <div className="max-w-[80%] self-start">
        <p className="mb-1 text-[11px] font-medium text-teal-700">{message.author} · Northstar agent</p>
        <div className="whitespace-pre-line rounded-2xl rounded-tl-sm border border-teal-100 bg-teal-50 px-3.5 py-2.5 text-sm text-slate-800 shadow-sm">
          {message.text}
        </div>
      </div>
    );
  }
  const isMember = message.role === "member";
  return (
    <div
      className={`max-w-[80%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
        isMember ? "self-end rounded-tr-sm bg-brand-600 text-white" : "self-start rounded-tl-sm bg-white text-slate-700"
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
        <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </div>
  );
}

function EndBanner({ conversation, onStartOver }: { conversation: StoredConversation; onStartOver: () => void }) {
  const status = conversation.handoff?.status;
  const optedOut = conversation.state.outreach?.outcome === "opted_out";
  const banner = optedOut
    ? { text: "Unsubscribed — no further messages", tone: "border-slate-100 bg-slate-50 text-slate-700", pulse: false }
    : status === "waiting"
      ? { text: "Connecting you to an agent…", tone: "border-amber-100 bg-amber-50 text-amber-800", pulse: true }
      : status === "closed"
        ? { text: "Chat ended", tone: "border-slate-100 bg-slate-50 text-slate-700", pulse: false }
        : { text: "Conversation complete", tone: "border-emerald-100 bg-emerald-50 text-emerald-800", pulse: false };

  return (
    <div className={`border-t p-4 text-center ${banner.tone}`}>
      <p className="flex items-center justify-center gap-2 text-sm font-medium">
        {banner.pulse && <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />}
        {banner.text}
      </p>
      <button type="button" onClick={onStartOver} className="mt-1 text-xs font-medium text-slate-600 underline-offset-2 hover:underline">
        Start a new conversation
      </button>
    </div>
  );
}

function LoadingPhone() {
  return (
    <div className="flex justify-center">
      <div className="h-[680px] w-full max-w-[380px] animate-pulse rounded-[2.5rem] border-[10px] border-slate-200 bg-white" />
    </div>
  );
}

function PanelCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </section>
  );
}
