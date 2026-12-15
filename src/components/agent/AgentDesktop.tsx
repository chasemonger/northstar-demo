"use client";

// The agent desktop: a queue of escalated conversations, and for the selected one the
// transcript, Nova's summary, a member snapshot, and AI-suggested replies.
// Reads and writes the shared demo store, so a handoff on /member (even in another
// window) appears here immediately, and the agent's replies appear there.
import { useEffect, useRef, useState } from "react";
import { AGENT_NAME, type MemberSnapshot, type SuggestionResult } from "@/lib/agent-assist/types";
import {
  closeConversation,
  markReadByAgent,
  memberMessageCount,
  saveSuggestions,
  sendAgentMessage,
  useDemoStore,
  type HandoffStatus,
  type StoredConversation,
} from "@/lib/demo-store";
import { maskDates, timeAgo } from "@/lib/format";
import { ESCALATION_LABELS, verificationStatus, type EscalationReason, type VerificationStatus } from "@/lib/responder/types";

const NEW_FOR_MS = 60_000; // how long a fresh escalation shows the "New" badge

const REASON_STYLES: Record<EscalationReason, string> = {
  clinical_question: "bg-rose-50 text-rose-700 ring-rose-200",
  frustration: "bg-orange-50 text-orange-700 ring-orange-200",
  requested_human: "bg-sky-50 text-sky-700 ring-sky-200",
  failed_verification: "bg-slate-100 text-slate-700 ring-slate-200",
  address_change: "bg-violet-50 text-violet-700 ring-violet-200",
};

const STATUS_STYLES: Record<HandoffStatus, { label: string; className: string }> = {
  waiting: { label: "Waiting", className: "bg-amber-100 text-amber-800" },
  connected: { label: "Connected", className: "bg-teal-100 text-teal-800" },
  closed: { label: "Closed", className: "bg-slate-100 text-slate-500" },
};

// How identity checks ended, and what that means for the agent.
const VERIFICATION_STYLES: Record<VerificationStatus, { label: string; className: string; guidance: string }> = {
  verified: { label: "Verified", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", guidance: "" },
  declined: {
    label: "Declined verification",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
    guidance: "The member declined to verify or didn't have their ID. Verify another way before discussing any account details.",
  },
  failed: {
    label: "Failed verification",
    className: "bg-red-50 text-red-700 ring-red-200",
    guidance: "The details the member gave didn't match, twice. Verify another way before discussing any account details.",
  },
  not_verified: {
    label: "Not verified",
    className: "bg-slate-100 text-slate-700 ring-slate-200",
    guidance: "Handed off right away, without finishing verification. Verify the member before discussing any account details.",
  },
};

const STATUS_ORDER: Record<HandoffStatus, number> = { waiting: 0, connected: 1, closed: 2 };

type Escalated = StoredConversation & { handoff: NonNullable<StoredConversation["handoff"]> };

export default function AgentDesktop() {
  const store = useDemoStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // null = looked up, but no such member
  const [snapshots, setSnapshots] = useState<Record<string, MemberSnapshot | null>>({});
  // The current time, for "4 min ago". Starts after the page loads in the browser
  // (the server can't know the viewer's clock) and ticks every 15 seconds.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  // The queue: escalated conversations, waiting first, then newest first.
  const queue: Escalated[] = (store?.conversations ?? [])
    .filter((c): c is Escalated => c.handoff !== null)
    .sort(
      (a, b) =>
        STATUS_ORDER[a.handoff.status] - STATUS_ORDER[b.handoff.status] ||
        b.handoff.escalatedAt.localeCompare(a.handoff.escalatedAt),
    );
  const selected = queue.find((c) => c.id === selectedId) ?? queue[0];

  // Fetch snapshots for verified members we haven't loaded yet (no AI, so it's free).
  const missingIds = [...new Set(queue.map((c) => c.state.verifiedMemberId))].filter(
    (id): id is string => !!id && !(id in snapshots),
  );
  const missingKey = missingIds.join(",");
  useEffect(() => {
    if (!missingKey) return;
    const ids = missingKey.split(",");
    fetch("/api/agent/snapshot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberIds: ids }),
    })
      .then((response) => response.json())
      .then((data: { snapshots: Record<string, MemberSnapshot> }) => {
        // Record every requested ID (null if not found) so we don't ask again.
        const found = Object.fromEntries(ids.map((id) => [id, data.snapshots[id] ?? null]));
        setSnapshots((current) => ({ ...current, ...found }));
      })
      .catch(() => {
        // Leave them missing; they'll be retried when the queue changes.
      });
  }, [missingKey]);

  // While the agent is looking at a conversation, new member messages count as read.
  const selectedUnread = selected?.handoff.agentUnread;
  const selectedConversationId = selected?.id;
  useEffect(() => {
    if (selectedConversationId && selectedUnread) markReadByAgent(selectedConversationId);
  }, [selectedConversationId, selectedUnread]);

  if (!store || !now) return <div className="h-96 animate-pulse rounded-xl bg-white" />;

  const waitingCount = queue.filter((c) => c.handoff.status === "waiting").length;
  const snapshotFor = (c: StoredConversation): MemberSnapshot | "loading" | null => {
    const id = c.state.verifiedMemberId;
    if (!id) return null;
    return id in snapshots ? snapshots[id] : "loading";
  };

  // On a narrow screen the conversation sits below the queue, so bring it into view.
  function select(id: string) {
    setSelectedId(id);
    if (window.innerWidth < 1024) panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <p className="rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900 lg:hidden">
        The agent desktop is built for a large screen. It works here, but for the handoff demo, open{" "}
        <span className="font-medium">/member</span> and <span className="font-medium">/agent</span> side by side
        on a computer.
      </p>

      <section className="self-start rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Queue</h2>
          <span className="text-xs text-slate-500">{waitingCount} waiting</span>
        </div>
        {queue.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">No escalations right now.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {queue.map((c) => (
              <QueueItem
                key={c.id}
                conversation={c}
                snapshot={snapshotFor(c)}
                selected={c.id === selected?.id}
                isNew={!c.seeded && now - new Date(c.handoff.escalatedAt).getTime() < NEW_FOR_MS}
                now={now}
                onSelect={() => select(c.id)}
              />
            ))}
          </ul>
        )}
      </section>

      <div ref={panelRef} className="min-w-0 scroll-mt-4">
        {selected ? (
          <ConversationPanel
            key={selected.id}
            conversation={selected}
            snapshot={snapshotFor(selected)}
            now={now}
            // Once the agent works in a conversation, keep it open even if the queue re-sorts.
            onEngage={() => setSelectedId(selected.id)}
          />
        ) : (
          <div className="flex items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white p-12 text-sm text-slate-400">
            Escalated conversations will appear here.
          </div>
        )}
      </div>
    </div>
  );
}

// --- Queue ---------------------------------------------------------------------------

function memberLabel(snapshot: MemberSnapshot | "loading" | null) {
  if (snapshot === null) return "Unverified member";
  if (snapshot === "loading") return "Verified member";
  return snapshot.name;
}

function QueueItem({
  conversation,
  snapshot,
  selected,
  isNew,
  now,
  onSelect,
}: {
  conversation: Escalated;
  snapshot: MemberSnapshot | "loading" | null;
  selected: boolean;
  isNew: boolean;
  now: number;
  onSelect: () => void;
}) {
  const { handoff } = conversation;
  const status = STATUS_STYLES[handoff.status];
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={`w-full px-4 py-3 text-left transition ${
          selected ? "bg-brand-50" : "hover:bg-slate-50"
        } ${isNew ? "animate-[pulse_1.5s_ease-in-out_3]" : ""}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
            {handoff.agentUnread && <span className="h-2 w-2 rounded-full bg-brand-500" aria-label="Unread" />}
            {memberLabel(snapshot)}
            {isNew && <span className="rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">New</span>}
          </p>
          <span className="shrink-0 text-xs text-slate-400">{timeAgo(handoff.escalatedAt, now)}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <ReasonBadge reason={handoff.reason} />
          <VerificationBadge status={verificationStatus(conversation.state)} />
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${status.className}`}>{status.label}</span>
        </div>
        <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">{handoff.summary}</p>
      </button>
    </li>
  );
}

function ReasonBadge({ reason }: { reason: EscalationReason }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${REASON_STYLES[reason]}`}>
      {ESCALATION_LABELS[reason]}
    </span>
  );
}

function VerificationBadge({ status }: { status: VerificationStatus }) {
  const { label, className } = VERIFICATION_STYLES[status];
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${className}`}>{label}</span>;
}

// --- Selected conversation -------------------------------------------------------------

function ConversationPanel({
  conversation,
  snapshot,
  now,
  onEngage,
}: {
  conversation: Escalated;
  snapshot: MemberSnapshot | "loading" | null;
  now: number;
  onEngage: () => void;
}) {
  const { handoff } = conversation;
  const closed = handoff.status === "closed";
  const [draft, setDraft] = useState("");
  const transcriptRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view. Scrolls the transcript only, never the whole page.
  useEffect(() => {
    const pane = transcriptRef.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [conversation.messages.length]);

  function send() {
    const text = draft.trim();
    if (!text) return;
    onEngage();
    sendAgentMessage(conversation.id, text);
    setDraft("");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{memberLabel(snapshot)}</h2>
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_STYLES[handoff.status].className}`}>
              {STATUS_STYLES[handoff.status].label}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <ReasonBadge reason={handoff.reason} />
            <VerificationBadge status={verificationStatus(conversation.state)} />
            Escalated {timeAgo(handoff.escalatedAt, now)}
          </p>
        </div>
        {!closed && (
          <button
            type="button"
            onClick={() => closeConversation(conversation.id)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Close conversation
          </button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <h3 className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Transcript
            </h3>
            <div ref={transcriptRef} className="flex max-h-[420px] flex-col gap-3 overflow-y-auto p-4">
              {conversation.messages.map((message, index) => (
                <TranscriptLine key={index} role={message.role} text={message.text} author={message.author} />
              ))}
            </div>
          </section>

          {closed ? (
            <p className="rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-slate-500 shadow-sm">
              This conversation is closed.
            </p>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <SuggestedReplies
                conversation={conversation}
                onPick={(text) => {
                  onEngage();
                  setDraft(text);
                }}
              />
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
                className="mt-3"
              >
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onFocus={onEngage}
                  rows={3}
                  maxLength={1000}
                  placeholder={`Reply to the member as ${AGENT_NAME}… (pick a suggestion to start)`}
                  className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">
                    {handoff.status === "waiting" ? "Sending joins you to the member's chat." : "The member sees this as a message from a person."}
                  </p>
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 disabled:bg-slate-300"
                  >
                    Send as {AGENT_NAME}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-brand-100 bg-brand-50/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-700">Nova&apos;s summary</h3>
            <p className="mt-2 text-sm text-slate-800">{handoff.summary}</p>
          </section>
          <SnapshotCard snapshot={snapshot} verification={verificationStatus(conversation.state)} />
        </div>
      </div>
    </div>
  );
}

function TranscriptLine({ role, text, author }: { role: string; text: string; author?: string }) {
  if (role === "event") return <p className="self-center text-xs text-slate-400">{text}</p>;

  const fromMember = role === "member";
  const label = fromMember ? "Member" : role === "nova" ? "Nova (AI)" : `${author ?? AGENT_NAME} (you)`;
  const bubble = fromMember
    ? "bg-slate-100 text-slate-800 rounded-tl-sm"
    : role === "nova"
      ? "bg-brand-50 text-slate-800 rounded-tr-sm"
      : "bg-teal-50 text-slate-800 border border-teal-100 rounded-tr-sm";

  return (
    <div className={`max-w-[80%] ${fromMember ? "self-start" : "self-end"}`}>
      <p className={`mb-1 text-[11px] font-medium ${fromMember ? "text-slate-500" : role === "nova" ? "text-brand-600 text-right" : "text-teal-700 text-right"}`}>
        {label}
      </p>
      {/* Dates of birth are masked on screen; the agent sees age in the snapshot instead. */}
      <div className={`whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm ${bubble}`}>{maskDates(text)}</div>
    </div>
  );
}

// --- Suggested replies -----------------------------------------------------------------

async function requestSuggestions(conversation: Escalated): Promise<SuggestionResult> {
  const response = await fetch("/api/agent/suggestions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transcript: conversation.messages
        .filter((m) => m.role !== "event")
        .map((m) => ({ role: m.role, text: m.text })),
      reason: conversation.handoff.reason,
      summary: conversation.handoff.summary,
      verifiedMemberId: conversation.state.verifiedMemberId,
      verification: verificationStatus(conversation.state),
    }),
  });
  if (!response.ok) throw new Error(`Suggestions request failed (${response.status})`);
  return response.json();
}

function SuggestedReplies({
  conversation,
  onPick,
}: {
  conversation: Escalated;
  onPick: (text: string) => void;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const inFlight = useRef<string | null>(null);
  const count = memberMessageCount(conversation);
  const key = `${conversation.id}:${count}`;
  const cached = conversation.suggestions;
  const isStale = !cached || cached.forMemberMessageCount !== count;
  const failed = failedKey === key;
  const loading = refreshing || (isStale && !failed);

  // Starts a request (unless one is already running for this message) and caches the
  // result in the store, so every window sees it. React state only changes in callbacks.
  function loadSuggestions(onDone?: () => void) {
    if (inFlight.current === key) return;
    inFlight.current = key;
    const requestKey = key;
    requestSuggestions(conversation)
      .then((result) =>
        saveSuggestions(conversation.id, { forMemberMessageCount: count, suggestions: result.suggestions, mode: result.mode }),
      )
      .catch(() => setFailedKey(requestKey))
      .finally(() => {
        inFlight.current = null;
        onDone?.();
      });
  }

  function refresh() {
    setFailedKey(null);
    setRefreshing(true);
    loadSuggestions(() => setRefreshing(false));
  }

  // Fetch once per new member message (not on every click into the conversation).
  useEffect(() => {
    if (isStale && !failed) loadSuggestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadSuggestions changes every render; key captures what matters
  }, [key, isStale, failed]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Suggested replies
          {cached && !isStale && (
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] normal-case ${cached.mode === "live" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              {cached.mode === "live" ? "Live AI" : "Demo mode"}
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:text-slate-300"
        >
          {loading ? "Thinking…" : "Refresh"}
        </button>
      </div>

      {isStale && loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : isStale && failed ? (
        <p className="text-sm text-slate-500">Couldn&apos;t load suggestions. You can still type a reply.</p>
      ) : (
        <div className="space-y-2">
          {cached?.suggestions.map((suggestion, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPick(suggestion)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 transition hover:border-teal-300 hover:bg-teal-50"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Member snapshot ---------------------------------------------------------------------

function SnapshotCard({
  snapshot,
  verification,
}: {
  snapshot: MemberSnapshot | "loading" | null;
  verification: VerificationStatus;
}) {
  if (snapshot === null) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800">Member snapshot</h3>
          <VerificationBadge status={verification} />
        </div>
        <p className="mt-2 text-sm text-amber-900">
          {VERIFICATION_STYLES[verification].guidance || "Member record not found."}
        </p>
      </section>
    );
  }
  if (snapshot === "loading") return <div className="h-64 animate-pulse rounded-xl bg-white" />;

  const rows: [string, string][] = [
    ["Member ID", snapshot.memberId],
    ["Age", String(snapshot.age)],
    ["Plan", snapshot.planName],
    ["Member since", snapshot.memberSince],
    ["Phone", snapshot.phone],
    ["Address", snapshot.mailingAddress],
    ["Primary care", snapshot.primaryCare ? `${snapshot.primaryCare.name}\n${snapshot.primaryCare.clinic}` : "None on file"],
    ["Nurse line", snapshot.nurseLinePhone],
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Member snapshot</h3>
        <VerificationBadge status={verification} />
      </div>
      <p className="mt-2 font-semibold text-slate-900">{snapshot.name}</p>
      <dl className="mt-2 space-y-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[96px_1fr] gap-2">
            <dt className="text-slate-500">{label}</dt>
            <dd className="whitespace-pre-line text-slate-800">{value}</dd>
          </div>
        ))}
      </dl>
      {snapshot.careGaps.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open care gaps</p>
          <ul className="mt-1.5 space-y-1">
            {snapshot.careGaps.map((gap) => (
              <li key={gap.measure} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-slate-800">{gap.measure}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    gap.status === "overdue" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {gap.status === "overdue" ? "Overdue" : `Due ${gap.dueDate}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
