// The shared demo state, kept in the browser's localStorage (see CLAUDE.md).
//
// Both /member and /agent read and write conversations here. When one window writes,
// the browser fires a "storage" event in every OTHER window of the same browser, so
// the other screens re-render immediately — that's what makes the side-by-side
// handoff demo work. Screens subscribe with React's useSyncExternalStore.
import { useSyncExternalStore } from "react";
import seedEscalations from "../../data/seed-escalations.json";
import { AGENT_NAME, AGENT_TEAM } from "./agent-assist/types";
import { CARE_GAP_CAMPAIGN } from "./outreach";
import {
  INITIAL_STATE,
  NOVA_GREETING,
  type ConversationState,
  type EscalationReason,
  type FallbackReason,
  type ResponderMode,
  type ResponderResult,
  type ToolTrace,
} from "./responder/types";

const STORAGE_KEY = "northstar-demo:v1";
const STALE_AFTER_MS = 12 * 60 * 60_000; // a demo left untouched this long starts fresh

// --- Shapes ------------------------------------------------------------------------

export interface StoredMessage {
  role: "member" | "nova" | "agent" | "event"; // "event" = e.g. "Jordan joined the chat"
  text: string;
  at: string; // ISO timestamp
  author?: string; // agent's name, for agent messages
}

// One member message and the tool calls Nova made to answer it.
export interface TraceTurn {
  memberText: string;
  mode: ResponderMode;
  calls: ToolTrace[];
}

export type HandoffStatus = "waiting" | "connected" | "closed";

export interface Handoff {
  reason: EscalationReason;
  summary: string;
  escalatedAt: string;
  status: HandoffStatus;
  agentUnread: boolean; // the member wrote something the agent hasn't opened yet
}

export interface SuggestionCache {
  forMemberMessageCount: number; // suggestions are refreshed when the member writes again
  suggestions: string[];
  mode: ResponderMode;
}

export interface StoredConversation {
  id: string;
  startedAt: string;
  seeded: boolean;
  messages: StoredMessage[];
  state: ConversationState; // Nova's state (verification, escalation)
  mode: ResponderMode | null; // who wrote Nova's latest reply
  fallbackReason: FallbackReason | null;
  trace: TraceTurn[];
  handoff: Handoff | null; // set once Nova escalates
  suggestions: SuggestionCache | null;
}

export interface DemoData {
  version: 1;
  conversations: StoredConversation[];
  currentMemberConversationId: string | null; // the conversation open on /member
}

// --- Seed data ---------------------------------------------------------------------

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

// Builds the seeded past escalations with fresh timestamps, so they always look recent.
function buildSeedData(): DemoData {
  const conversations: StoredConversation[] = seedEscalations.map((seed) => ({
    id: seed.id,
    startedAt: minutesAgo(seed.messages[0].minutesAgo),
    seeded: true,
    messages: seed.messages.map((m) => ({
      role: m.role as StoredMessage["role"],
      text: m.text,
      at: minutesAgo(m.minutesAgo),
    })),
    state: {
      ...INITIAL_STATE,
      status: "escalated",
      verifiedMemberId: seed.verifiedMemberId,
      failedVerifications: seed.failedVerifications,
      escalation: { reason: seed.reason as EscalationReason, summary: seed.summary },
    },
    mode: null,
    fallbackReason: null,
    trace: [],
    handoff: {
      reason: seed.reason as EscalationReason,
      summary: seed.summary,
      escalatedAt: minutesAgo(seed.minutesAgo),
      status: "waiting",
      agentUnread: true,
    },
    suggestions: null,
  }));
  return { version: 1, conversations, currentMemberConversationId: null };
}

// --- Reading, writing, subscribing --------------------------------------------------

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedData: DemoData | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// Returns the same object until the stored JSON changes (required by useSyncExternalStore).
function getSnapshot(): DemoData | null {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedData = raw ? (JSON.parse(raw) as DemoData) : null;
    } catch {
      cachedData = null;
    }
  }
  return cachedData;
}

function write(data: DemoData) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the demo keeps working in this window only.
  }
  // The "storage" event only fires in OTHER windows, so notify this window ourselves.
  listeners.forEach((listener) => listener());
}

function isStale(data: DemoData): boolean {
  const latest = Math.max(0, ...data.conversations.flatMap((c) => c.messages.map((m) => new Date(m.at).getTime())));
  return Date.now() - latest > STALE_AFTER_MS;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);

  // First visit, cleared storage, or a demo last used hours ago (its "6 min ago" queue
  // would read "3 days ago"): start from the seed data.
  const data = getSnapshot();
  if (!data || isStale(data)) write(buildSeedData());

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

// The hook screens use. Returns null until the browser has loaded the store.
export function useDemoStore(): DemoData | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

// Applies a change to the latest stored data (re-read each time, so two windows
// don't overwrite each other's earlier changes).
function update(change: (data: DemoData) => DemoData) {
  write(change(getSnapshot() ?? buildSeedData()));
}

function updateConversation(id: string, change: (c: StoredConversation) => StoredConversation) {
  update((data) => ({
    ...data,
    conversations: data.conversations.map((c) => (c.id === id ? change(c) : c)),
  }));
}

function now(): string {
  return new Date().toISOString();
}

// --- Actions (one per thing that can happen in the demo) ----------------------------

// Starts a fresh conversation on /member. Earlier ones stay (escalated ones stay in the queue).
export function startMemberConversation(): string {
  const id = crypto.randomUUID();
  const conversation: StoredConversation = {
    id,
    startedAt: now(),
    seeded: false,
    messages: [{ role: "nova", text: NOVA_GREETING, at: now() }],
    state: INITIAL_STATE,
    mode: null,
    fallbackReason: null,
    trace: [],
    handoff: null,
    suggestions: null,
  };
  update((data) => ({
    ...data,
    conversations: [...data.conversations, conversation],
    currentMemberConversationId: id,
  }));
  return id;
}

// Proactive outreach: Nova texts the member first. Opens on /member like any conversation.
export function startOutreachConversation(): string {
  const id = crypto.randomUUID();
  const conversation: StoredConversation = {
    id,
    startedAt: now(),
    seeded: false,
    messages: [{ role: "nova", text: CARE_GAP_CAMPAIGN.firstText, at: now() }],
    state: {
      ...INITIAL_STATE,
      outreach: { campaignId: CARE_GAP_CAMPAIGN.id, memberId: CARE_GAP_CAMPAIGN.memberId, outcome: "no_response" },
      // The scripted responder's starting step; Claude reads the transcript instead.
      script: { step: "outreach_awaiting_dob", pendingMemberId: null },
    },
    mode: null,
    fallbackReason: null,
    trace: [],
    handoff: null,
    suggestions: null,
  };
  update((data) => ({
    ...data,
    conversations: [...data.conversations, conversation],
    currentMemberConversationId: id,
  }));
  return id;
}

// The member wrote to Nova (before handoff).
export function recordMemberMessage(id: string, text: string) {
  updateConversation(id, (c) => ({
    ...c,
    messages: [...c.messages, { role: "member", text, at: now() }],
  }));
}

// Nova replied. If Nova escalated, the conversation enters the agent queue.
export function recordNovaResult(id: string, memberText: string, result: ResponderResult) {
  updateConversation(id, (c) => {
    const escalation = result.state.escalation;
    const justEscalated = result.state.status === "escalated" && !c.handoff && escalation;
    return {
      ...c,
      messages: [...c.messages, { role: "nova", text: result.reply, at: now() }],
      state: result.state,
      // STOP/HELP replies come from code ("rule"), so keep showing who wrote Nova's last real reply.
      mode: result.mode === "rule" ? c.mode : result.mode,
      fallbackReason: result.mode === "rule" ? c.fallbackReason : (result.fallbackReason ?? null),
      trace: [...c.trace, { memberText, mode: result.mode, calls: result.trace }],
      handoff: justEscalated
        ? { reason: escalation.reason, summary: escalation.summary, escalatedAt: now(), status: "waiting", agentUnread: true }
        : c.handoff,
    };
  });
}

// The agent sent a message. The first one also announces that the agent joined.
export function sendAgentMessage(id: string, text: string) {
  updateConversation(id, (c) => {
    if (!c.handoff || c.handoff.status === "closed") return c;
    const joined: StoredMessage[] =
      c.handoff.status === "waiting"
        ? [{ role: "event", text: `${AGENT_NAME} from ${AGENT_TEAM} joined the chat`, at: now() }]
        : [];
    return {
      ...c,
      messages: [...c.messages, ...joined, { role: "agent", text, at: now(), author: AGENT_NAME }],
      handoff: { ...c.handoff, status: "connected", agentUnread: false },
    };
  });
}

// The member replied to the agent (after handoff, Nova is out of the loop).
export function sendMemberMessageToAgent(id: string, text: string) {
  updateConversation(id, (c) => ({
    ...c,
    messages: [...c.messages, { role: "member", text, at: now() }],
    handoff: c.handoff ? { ...c.handoff, agentUnread: true } : c.handoff,
  }));
}

export function markReadByAgent(id: string) {
  updateConversation(id, (c) =>
    c.handoff?.agentUnread ? { ...c, handoff: { ...c.handoff, agentUnread: false } } : c,
  );
}

export function closeConversation(id: string) {
  updateConversation(id, (c) => {
    if (!c.handoff || c.handoff.status === "closed") return c;
    return {
      ...c,
      messages: [...c.messages, { role: "event", text: `${AGENT_NAME} ended the chat`, at: now() }],
      handoff: { ...c.handoff, status: "closed", agentUnread: false },
    };
  });
}

export function saveSuggestions(id: string, suggestions: SuggestionCache) {
  updateConversation(id, (c) => ({ ...c, suggestions }));
}

// Back to the seeded queue, fresh timestamps, and no member conversation.
export function resetDemo() {
  write(buildSeedData());
}

// --- Small helpers screens use ------------------------------------------------------

// Reads one conversation right now (outside React rendering, e.g. in a click handler).
export function getConversation(id: string): StoredConversation | undefined {
  return getSnapshot()?.conversations.find((c) => c.id === id);
}

export function memberMessageCount(c: StoredConversation): number {
  return c.messages.filter((m) => m.role === "member").length;
}
