# Northstar Health Plan — AI Contact Center Demo

A portfolio demo of an AI assistant working inside a health plan contact center.
**Northstar Health Plan** is a fictional regional Medicaid + ACA plan (~400K members, 250-agent contact center)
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
- Next: agent desktop, dashboard, proactive outreach

### Try it

Open `/member` and use the "Try a scenario" buttons, or type it yourself.
Test member: **Dana Whitfield**, member ID `NSH-100101`, date of birth `04/12/1991`.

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
| `/`          | Landing page that frames the story, links to each screen, and resets the demo |
| `/member`    | Phone-style chat where the member talks to Nova |
| `/agent`     | Agent desktop: escalation queue, transcript, AI summary, member snapshot, suggested replies |
| `/dashboard` | Leader dashboard: containment, hours saved, escalations by reason, ROI calculator |

## Project layout

```
data/                 Synthetic data (JSON) — the "backend systems" Nova's tools look things up in
  members.json        8 members across both plans; NSH-100103 has an overdue colorectal screening
  benefits.json       2 plans: Northstar Medicaid Care and Northstar Silver 70 (ACA)
  providers.json      15 in-network providers across the Twin Cities
  zip-codes.json      Approximate ZIP centroids, used to find providers "near me"
src/
  app/                One folder per route (Next.js App Router); layout.tsx holds the shared header
    api/chat/route.ts Chat API: validates the request, asks the responder for a reply
  components/         Reusable UI pieces (Header, PageHeader, Placeholder)
    chat/MemberChat   Phone-frame chat UI + presenter panel
  lib/types.ts        TypeScript shapes of the data
  lib/data.ts         Typed imports of the JSON data
  lib/tools.ts        Data lookups (verifyMember, getBenefits, findProviders, orderIdCard)
  lib/rate-limit.ts   Per-IP rate limit for the chat route
  lib/responder/      Everything that decides what Nova says
    types.ts          The Responder interface + message/state/trace types
    tool-executor.ts  Runs a tool call and enforces the rules in code — shared by both responders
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

## Tech stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Anthropic Claude (`claude-haiku-5-5` by default, set with `ANTHROPIC_MODEL`) via `@anthropic-ai/sdk`,
  called only from the server-side `/api/chat` route — the API key never reaches the browser
- Deployed on Vercel

## Design decisions

- **JSON files instead of a database.** The data is small, read-only, and easy to show in an interview.
  In a real deployment these would be calls to the plan's member, benefits, and provider directory systems.
- **Plain Tailwind, no component library.** Fewer dependencies and every piece of UI is visible in the code.
- **Stateless API.** Vercel servers don't remember anything between requests, so the browser sends the
  transcript and conversation state with every message and gets the updated state back. No database needed.
- **A hand-written tool loop instead of the SDK's tool runner.** The SDK has a (beta) helper that runs the loop
  for you, but our tools need to update conversation state (verified, escalated), and a short explicit loop is
  easier to explain and to put guardrails on.
- **Haiku at low effort.** The chat channel needs fast, short replies, and the public link needs to be cheap.
- **No keyword pre-filter in live mode.** The script escalates on words like "medication"; in live mode Claude
  judges intent, so a routine refill question isn't wrongly escalated. Rules that must hold are enforced in code.
- **Synthetic data only.** Phone numbers use the reserved 555-01xx range, and addresses use invented street names.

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

### Falling back mid-conversation can restart a flow

If Claude fails partway through a conversation, the scripted responder takes over for that message. The script
doesn't know where Claude was in the conversation, so it may ask the member to start an ID card request again.
Safety still holds: escalation triggers and verification rules work the same in both modes.
