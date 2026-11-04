# Northstar Health Plan — AI Contact Center Demo

A portfolio demo of an AI assistant working inside a health plan contact center.
**Northstar Health Plan** is a fictional regional Medicaid + ACA plan (~400K members, ~110-agent contact center)
whose phone queue is clogged with routine contacts. The demo shows:

- **Nova**, an AI assistant, resolving routine requests (replacement ID cards, benefits, finding providers)
- **Proactive outreach** to a member with an overdue screening
- **Escalation** of clinical or frustrated conversations to a human agent, with an AI summary and suggested replies
- A **leader dashboard** with containment metrics and an ROI calculator

> All data is synthetic. No real people, member IDs, or health information.

## Status

- Done: project scaffold, shared header, synthetic data
- Done: member chat in **demo mode** (scripted replies) for the ID card happy path and escalation
  (clinical question, asking for a human, failed verification, address change)
- Done: **live mode** with Claude tool use, automatic fallback to demo mode, per-IP rate limit,
  and a tool-call trace in the "Behind the scenes" panel
- Done: **agent desktop** with live handoff between `/member` and `/agent`, AI-suggested replies,
  member snapshot, seeded queue, and Reset demo
- Done: **proactive care-gap outreach**: Nova texts first, verifies by date of birth, explains the
  screening and finds clinics; STOP and HELP handled in code; outcome recorded for the dashboard
- Done: **leader dashboard** with live KPIs blended with a simulated pilot baseline, escalations by reason,
  the outreach funnel, and an ROI calculator that shows its math
- Done: **polish pass** for the public link: the landing page is a guided tour, an about footer, phone layouts,
  and QA fixes in both live and demo mode
- **Before sharing the link:** fill in the name, LinkedIn, and GitHub placeholders at the top of
  `src/components/Footer.tsx`

### Try it

The landing page (`/`) is a short guided tour for someone opening the link cold: the problem in one line,
three scenarios with exactly what to type, and an **Open both windows** button that puts `/member` in its own
window and `/agent` in this one for the handoff demo.

Or open `/member` and use the "Try a scenario" buttons, or type it yourself.
Test member: **Dana Whitfield**, member ID `NSH-100101`, date of birth `04/12/1991`.

For the handoff demo, open `/member` and `/agent` in two windows of the **same browser**, side by side.
Escalate on `/member` (e.g. "Clinical question") and it appears in the `/agent` queue immediately; reply from
`/agent` and it appears in the member's chat, labeled as a human agent.

For outreach, click **Send care-gap outreach** on `/`. Nova texts synthetic member **Linda Vang**
(`NSH-100103`), who is overdue for a colorectal screening. Reply with her date of birth `02/18/1967`, or try
`STOP` or `HELP`. The presenter panel has these as one-click replies and shows the outreach outcome.

For the dashboard, open `/dashboard` and click **Send care-gap outreach** in the outreach card: the member view
opens in its own phone-sized window and the dashboard stays on screen. Every chat or outreach reply moves the
numbers (look for "+1 live" and the "This demo session" strip). End on the ROI calculator.

## Running locally

Requires Node.js 20+.

```bash
npm install
cp .env.local.example .env.local   # then add your ANTHROPIC_API_KEY (optional)
npm run dev
```

Open http://localhost:3000. Without an API key the chat runs in demo mode (scripted replies).
With a key, the phone header shows **Live AI**.

## Screens

| Route        | What it is |
|--------------|------------|
| `/`          | Guided tour: the problem, three scenarios with what to type, side-by-side setup, Reset demo |
| `/member`    | Phone-style chat where the member talks to Nova |
| `/agent`     | Agent desktop: escalation queue, transcript, AI summary, member snapshot, suggested replies |
| `/dashboard` | Leader dashboard: containment, hours saved, escalations by reason, outreach funnel, ROI calculator |

## Project layout

```
data/                 Synthetic data (JSON) — the "backend systems" Nova's tools look things up in
  members.json        8 members across both plans; NSH-100103 has an overdue colorectal screening
  benefits.json       2 plans: Northstar Medicaid Care and Northstar Silver 70 (ACA)
  providers.json      15 in-network providers across the Twin Cities
  zip-codes.json      Approximate ZIP centroids, used to find providers "near me"
  seed-escalations.json  3 past escalations so the agent queue isn't empty on a cold open
  dashboard-baseline.json  Simulated 30-day pilot numbers, so the dashboard isn't empty on a cold open
src/
  app/                One folder per route (Next.js App Router); layout.tsx holds the shared header
    api/chat/route.ts Chat API: validates the request, asks the responder for a reply
    api/agent/        Agent APIs: snapshot (member details, no AI) and suggestions (AI)
  components/         Reusable UI pieces (Header, Footer, PageHeader, ResetDemoButton, SendOutreachButton,
                      OpenSideBySideButton)
    chat/MemberChat   Phone-frame chat UI + presenter panel
    agent/AgentDesktop  Queue, transcript, summary, snapshot, suggested replies
    dashboard/        KPI tiles, session strip, bar charts, ROI calculator
  lib/types.ts        TypeScript shapes of the data
  lib/data.ts         Typed imports of the JSON data
  lib/tools.ts        Data lookups (verifyMember, getBenefits, findProviders, orderIdCard)
  lib/rate-limit.ts   Per-IP rate limit for the chat and suggestions routes
  lib/demo-store.ts   Shared demo state in localStorage, synced live across windows
  lib/outreach.ts     The care-gap campaign: recipient, first text, covered options, SMS keywords, outcomes
  lib/metrics.ts      Demo store → dashboard numbers (live), plus the pilot baseline
  lib/roi.ts          ROI calculator inputs, defaults, and formulas (pure math)
  lib/agent-assist/   Member snapshot + suggested replies (Claude, with scripted fallback)
  lib/responder/      Everything that decides what Nova says
    types.ts          The Responder interface + message/state/trace types
    tool-executor.ts  Runs a tool call and enforces the rules in code — shared by both responders
    sms-keywords.ts   Fixed STOP / HELP replies for outreach texts, handled before any responder
    claude.ts         Live responder: Claude + the tool-use loop
    prompt.ts         Nova's system prompt (the rules) + a per-turn note about the conversation
    scripted.ts       Demo-mode responder: keyword-driven script
    index.ts          getResponder() — picks Claude or the script, and handles fallback
```

## Architecture: the responder

The chat UI and the API route never decide what Nova says. They hand the conversation to a
**responder**, which follows one small interface:

```ts
interface Responder {
  respond(messages, state): Promise<{ reply, state, mode }>
}
```

```
MemberChat (browser) ──POST /api/chat──▶ route.ts ──▶ getResponder() ──▶ Claude responder   (live)
                       (rate limit)                              └──▶ scripted responder (demo / fallback)
                                         both use ──▶ tool-executor.ts ──▶ lib/tools.ts ──▶ /data/*.json
```

**Which responder runs** (`lib/responder/index.ts`):

| Situation | Responder | Indicator |
|---|---|---|
| No `ANTHROPIC_API_KEY` | Scripted | Demo mode |
| Over 20 messages / 5 min from one IP | Scripted | Demo mode |
| Over 60 messages / 5 min from one IP | Request rejected (429) | — |
| Otherwise | Claude | Live AI |
| Claude errors, refuses, times out, or misbehaves | Scripted, for that message | Demo mode |

`mode` is set by whichever responder actually wrote each reply, so the indicator is always accurate.

### The tool-use loop (`claude.ts`)

For each member message:

1. Send Claude Nova's system prompt, the conversation so far, and the 5 tool definitions.
2. If Claude replies with **tool requests** (`stop_reason: "tool_use"`), the server runs each one through
   `executeTool()`, appends Claude's request and the results to the conversation, and goes back to step 1.
3. When Claude replies with **text** (`stop_reason: "end_turn"`), that text is Nova's reply.
4. Guardrails: at most 5 tool rounds per message, `max_tokens: 1024`, effort `low`, a 15-second timeout.
   Any other stop reason (refusal, hit `max_tokens`) or error throws, and `index.ts` falls back to the script.

### Rules enforced in code, not just in the prompt (`tool-executor.ts`)

The system prompt tells Nova the rules, but the important ones don't depend on the model obeying:

- `get_benefits` and `order_id_card` **refuse unless identity is verified**.
- `order_id_card` takes **no member ID**: it always uses the verified member, so it can't be pointed at someone else.
- The **2nd failed verification escalates automatically**, whatever the model does next.
- Escalation reasons are checked against a fixed list.

### Tool-call trace

Every tool call returns a small trace (tool name, inputs, one-line result) that the "Behind the scenes" panel
shows per message, so a presenter can point at exactly what the AI did. Dates of birth are masked on the
server before the trace is sent to the browser. The scripted responder uses the same executor, so the trace
looks the same in demo mode.

## Architecture: the handoff

### Shared state between screens (`lib/demo-store.ts`)

All conversations live in one object in the browser's localStorage. `/member` writes each turn there; `/agent`
reads the same object. When one window writes to localStorage, the browser fires a `storage` event in every
*other* window of the same browser; the store listens for it, and screens subscribe through React's
`useSyncExternalStore`, so both screens re-render the moment anything changes. No server, no WebSockets.

Every change goes through one named action (`recordNovaResult`, `sendAgentMessage`, `closeConversation`,
`resetDemo`…), each re-reading the latest stored data before writing, so two windows don't overwrite each other.

### Handoff lifecycle

```
Nova escalates ──▶ waiting ──(agent sends first message)──▶ connected ──(agent closes)──▶ closed
                 "Connecting you…"      "Jordan joined the chat"          "Jordan ended the chat"
```

- **Waiting:** the conversation appears in the queue with reason, time, and Nova's summary. The member sees
  "Connecting you to an agent…".
- **Connected:** the member's phone switches to the agent (teal header, "Human agent" label), and the member can
  reply. From here on, member messages go to the agent only; Nova is out of the loop.
- **Closed:** both sides see the chat has ended. Closed conversations stay in the queue, at the bottom.

### What the agent sees

- **Nova's summary:** written by Nova when it called `escalate_to_agent` (or a scripted summary in demo mode).
- **Member snapshot** (`/api/agent/snapshot`, no AI): only for verified members, built on the server from
  `/data`. It shows age rather than date of birth, plan, contact info, primary care, and open care gaps, so an
  agent handling a billing call can also close an overdue screening. Unverified members get a "verify first"
  notice instead. Dates of birth in the transcript are masked on screen.
- **Suggested replies** (`/api/agent/suggestions`): 3 replies from Claude (structured JSON output), or
  scripted templates per escalation reason when Claude isn't available, with a Live AI / Demo mode tag.
  The agent clicks one, edits it, and sends it. Suggestions are cached per member message, so clicking around
  the queue doesn't re-call Claude. The prompt keeps agents out of clinical territory: for clinical questions
  it suggests a warm transfer to the nurse line instead of asking about symptoms.

### Reset demo

The landing page's Reset demo button replaces the store with the 3 seeded escalations (with fresh timestamps
so they always look recent). Every open window updates immediately.

The same thing happens automatically when a page loads and nothing in the store is newer than 12 hours.
Without that, someone who opened the link last week would see a queue that says "6 days ago".

## Architecture: proactive outreach

A real health plan doesn't wait for members to call about overdue screenings; it reaches out. The
**Send care-gap outreach** button on the landing page starts a conversation where Nova texts first.

```
Send outreach ──▶ Nova's first text ──▶ member replies with DOB ──▶ verify_member ──▶ care gap + 3 clinics
  (no_response)    (no health details)     (engaged)                 (code-checked)      (providers_shown)
                         │
                         ├── STOP ──▶ fixed confirmation, conversation closed   (opted_out)
                         ├── HELP ──▶ fixed info reply, conversation continues
                         └── clinical question / 2 failed DOBs ──▶ agent queue  (escalated)
```

**The first text has no health details.** Texts show on lock screens and phones get shared, so the first
message says only that a no-cost preventive screening is due, and asks for the date of birth. No name, no
screening type. The campaign settings live in `lib/outreach.ts`.

**Rules enforced in code, not just the prompt** (`tool-executor.ts`):

- `verify_member` always checks the date of birth against the member we texted, whatever ID the model passes.
- The care gap details only come back *inside* a successful `verify_member` result, so Nova has nothing to
  leak before verification.
- `find_providers` is blocked until verification, because the specialty searched for would hint at the topic.

**Two covered options, no recommendation.** After verification, Nova explains that the screening is due and
costs $0 on the member's plan. It describes the at-home stool test and the colonoscopy as equal covered
options, says their doctor can help them choose, and lists 1 GI clinic plus 2 primary care clinics (who can
order the at-home test). The option wording is approved campaign content in `lib/outreach.ts`, not something
the model makes up. "Which one should I pick?" gets "your doctor can help you decide"; questions about
pain, prep, or risks are clinical and escalate.

**STOP and HELP are handled in code, before the AI** (`sms-keywords.ts`, called from the chat route). Real SMS
programs are required to honor these keywords exactly, so they never go to Claude or the script:

- **STOP** (also STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT): a fixed confirmation, then the conversation is
  closed and the API refuses further messages. It runs *before* the rate limit, so an opt-out is honored
  even from a throttled IP.
- **HELP** (also INFO): a fixed reply with the plan name, Member Services number, and how to opt out.
- Only a message that is *just* the keyword counts: "please don't stop texting me" goes to Nova as normal.
- The trace shows these as `sms_keyword` with "AI not called", and labels the turn **Rule**.

**Outcome on the conversation.** Each outreach conversation records `state.outreach.outcome`: `no_response` →
`engaged` → `providers_shown`, or `escalated` / `opted_out`, which replace anything earlier. Outcomes only move
forward. The dashboard counts these.

**Why Claude needs a different prompt after verification.** Claude only sees the *text* of earlier turns, not
the tool calls behind them. Before this fix, a "thanks!" after the clinic list made Claude think it had shared
details without verifying, so it verified again and apologized. Now the prompt tells Claude, once the member
is verified, that verification and the clinic search already happened.

## Architecture: the dashboard

The dashboard reads the same localStorage store as `/member` and `/agent`, so it updates live when anything
happens in another window.

### Two sources, labeled separately (`lib/metrics.ts`)

- **Live:** conversations from this demo session. Seeded queue items are left out (the baseline covers them).
- **Baseline:** a simulated 30-day pilot (`data/dashboard-baseline.json`), so the screen looks realistic on a
  cold open. About 4,800 chat conversations: roughly 5% of Northstar's ~100K contacts a month.

The headline tiles show **baseline + live**, with a "+N live" chip and a brief highlight when a number changes.
One demo chat moves a 4,800-conversation rate by about 0.01 points, which nobody can see, so the
**"This demo session"** strip shows the live numbers on their own. Hovering a bar shows the baseline/live split.

### What counts as what

| Metric | Definition |
|---|---|
| Conversations handled | The member sent at least one message (an unanswered outreach text doesn't count) |
| Contained | Handled, and Nova never handed off to a human |
| Escalated | Handled, with a handoff; grouped by the handoff reason |
| Agent hours saved | Contained × average handle time (the calculator's input) |
| Outreach funnel | Sent = every outreach conversation; Engaged = `engaged` + `providers_shown`; opted out and escalated shown beside the funnel |

**Why "contained" isn't `status: "resolved"`:** only the script and STOP set that status. In live mode,
a finished ID card order stays `active`, so "never handed off" is the definition that works in both modes.

### The ROI calculator (`lib/roi.ts`)

| Step | Formula | Defaults |
|---|---|---|
| Routine contacts | volume × % routine | 1.2M × 45% = 540,000 |
| Contained | routine × containment | × 60% = 324,000 |
| Gross savings | contained × cost per agent-handled contact | × $7 = $2,268,000 |
| AI cost | **routine** contacts × AI cost per conversation | 540,000 × $0.05 = $27,000 |
| Net annual savings | gross − AI cost | **$2,241,000** |
| Agent hours freed | contained × handle time ÷ 60 | × 8 min = 43,200 hrs |
| FTEs freed | hours ÷ productive hours per FTE | ÷ 1,650 = 26.2 FTEs |

The same table is on screen, filled in with the current inputs, so a CFO can follow how the number was built.

- **AI cost is charged on every routine contact**, not just contained ones: Nova also handles the conversations
  it escalates. The conservative choice.
- **1,650 productive hours per FTE** is 2,080 paid hours less ~20% shrinkage (breaks, training, coaching).
  It's an editable input.
- **Staffing sanity check:** the calculator shows the FTEs this volume would need at this handle time
  (1.2M × 8 min ÷ 1,650 ≈ 97) next to Northstar's ~110 agents. The defaults reconcile; if someone types inputs
  that need more agents than Northstar has (or under half), it turns amber. A contact center leader checks
  this first: an ROI built on volume the team couldn't physically handle isn't credible.
- On screen, the assumptions are stated: cost per contact is fully loaded (an average, not a marginal cost);
  savings come from absorbing growth and attrition, not layoffs; dollars come from cost per contact, so handle
  time changes only the hours; implementation and licensing costs are excluded.

## Tech stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Anthropic Claude (`claude-haiku-5-5` by default, set with `ANTHROPIC_MODEL`) via `@anthropic-ai/sdk`,
  called only from the server-side `/api/chat` route — the API key never reaches the browser
- Deployed on Vercel

## Design decisions

- **JSON files instead of a database.** The data is small, read-only, and easy to show in an interview.
  In a real deployment these would be calls to the plan's member, benefits, and provider directory systems.
- **Plain Tailwind, no component library.** Fewer dependencies and every piece of UI is visible in the code.
- **Hand-built bar charts, no chart library.** The dashboard only needs horizontal bars, which are a few
  `div`s with a width. A library would be a new dependency for something this simple.
- **Baseline and live kept separate.** Mixing fake and live numbers without saying so would undercut the
  pitch if anyone asked. Every total is labeled as pilot baseline + this session, and the split is one hover away.
- **ROI math in a pure function.** `calculateRoi()` takes the inputs and returns every number, with no UI code,
  so it's easy to read aloud and to check by hand.
- **Stateless API.** Vercel servers don't remember anything between requests, so the browser sends the
  transcript and conversation state with every message and gets the updated state back. No database needed.
- **A hand-written tool loop instead of the SDK's tool runner.** The SDK has a (beta) helper that runs the loop
  for you, but our tools need to update conversation state (verified, escalated), and a short explicit loop is
  easier to explain and to put guardrails on.
- **Haiku at low effort.** The chat channel needs fast, short replies, and the public link needs to be cheap.
- **No keyword pre-filter in live mode.** The script escalates on words like "medication"; in live mode Claude
  judges intent, so a routine refill question isn't wrongly escalated. Rules that must hold are enforced in code.
- **localStorage instead of a backend for shared state.** `CLAUDE.md` calls for a single-presenter demo, and the
  `storage` event gives live cross-window updates with zero infrastructure.
- **Compliance keywords in code, not the model.** STOP/HELP must work every time, so they're plain string
  matching before any AI runs. The same pattern as the verification rules: use the model for judgment,
  use code for anything that must always hold.
- **Phones: usable, not identical.** On a phone the header scrolls away instead of sticking, the chat frame
  shrinks to fit the screen, and the agent desktop stacks (with a note that it's built for a large screen).
  A real agent desktop is a desktop tool, so it isn't redesigned for phones.
- **Synthetic data only.** Every phone number (members, providers, member services, nurse line) uses an area
  code plus the 555-0100–0199 range reserved for fictional use, so the public demo never shows a real number.
  Addresses use invented street names.

## Known tradeoffs

### Conversation state round-trips through the browser and could be tampered with

The conversation state — including `verifiedMemberId`, which says "this person passed the identity check" —
is stored in the browser and sent back to the server on every message. The API checks that the state has the
right *shape*, but it can't tell whether the browser changed the *values*. Someone with browser dev tools
could set `verifiedMemberId` to another member's ID and skip verification, or reset `failedVerifications`
to get unlimited guesses.

That's acceptable here because every member is fictional, there is nothing real to protect, and it keeps the
demo free of a database. **A real deployment would never trust the browser with this.** Instead it would:

- **Keep conversation state on the server**, in a session store such as Redis or a database, keyed by a
  random conversation ID. The browser would only hold that ID, which is meaningless on its own.
- **Record verification server-side**, so "verified" is only ever set by the server after `verifyMember`
  succeeds, and is tied to that session.
- **Rate-limit and lock out** repeated failed identity checks per member and per device, not just per
  conversation.
- **Authenticate the member** where possible (e.g. logged into the member portal or app), so the chat
  starts from a known identity instead of relying on member ID + date of birth alone.
- **Log every tool call** (who was verified, what was ordered) to an audit trail, which a health plan would
  need for HIPAA compliance.

A cheaper middle step, if a session store isn't available yet, is to have the server **sign** the state with a
secret key (an HMAC) before sending it to the browser, and reject any state whose signature doesn't match.
The browser could still see the state but couldn't change it without the server noticing.

### The rate limit is per server instance

The rate limit is kept in server memory. On Vercel, traffic can be spread across several server instances,
each with its own memory, so the real limit is "20 per instance", not 20 total. That's fine as a cost
guardrail for a demo, alongside a monthly spend limit set in the Anthropic Console. A real deployment would keep
the counts in a shared store (e.g. Redis) or use the hosting platform's firewall rate limiting.

### A chat in progress counts as contained

The dashboard counts a conversation as contained as soon as the member writes and until Nova hands off.
A chat that's still going, or one the member abandoned, counts the same as one Nova finished. A real
deployment would close conversations after inactivity and mark the outcome (resolved, abandoned,
escalated), often with a post-chat survey, and report containment only on closed conversations.

### Falling back mid-conversation can restart a flow

If Claude fails partway through a conversation, the scripted responder takes over for that message. The script
doesn't know where Claude was in the conversation, so it may ask the member to start an ID card request again.
Safety still holds: escalation triggers and verification rules work the same in both modes.

### The shared state only works within one browser

localStorage belongs to one browser on one computer. The live handoff works across windows and tabs of the same
browser, which is all a screen-shared demo needs, but a member on their phone and an agent at a desk would never
see each other's updates, and clearing site data resets everything. A real contact center would keep
conversations on a server (a database plus a real-time channel such as WebSockets), with agent sign-in, routing,
and conversation assignment, typically through the contact-center platform itself.
