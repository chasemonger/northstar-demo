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
- Next: Claude responder, agent desktop, dashboard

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

Open http://localhost:3000.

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
  lib/tools.ts        Nova's actions (verifyMember, orderIdCard…) — shared by every responder
  lib/responder/      Everything that decides what Nova says
    types.ts          The Responder interface + message/state types
    scripted.ts       Demo-mode responder: keyword-driven script
    index.ts          getResponder() — the one place that picks which responder runs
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
MemberChat (browser) ──POST /api/chat──▶ route.ts ──▶ getResponder() ──▶ scripted responder (today)
                                                                   └──▶ Claude responder (next)
                                         both use ──▶ lib/tools.ts ──▶ /data/*.json
```

- **The scripted responder** (demo mode) handles the demo flows with keyword matching. It still calls the real
  tool functions, so names, addresses, and confirmation numbers come from the data, not hard-coded text.
- **The Claude responder** (next step) will implement the same interface and give Claude the same tools.
  Switching is a change to `getResponder()` only: use Claude when an API key is set, and fall back to the
  scripted responder if the API fails, so a live demo never dies on stage.
- **Safety rules run first.** The scripted responder checks every message for clinical questions or a request
  for a human *before* any flow logic, and escalates instead of answering. After 2 failed identity checks it
  escalates too.
- **`mode`** tells the UI whether the reply was scripted (`"demo"`) or from Claude (`"live"`); the UI shows a
  small "Demo mode" tag in demo mode.

## Tech stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Anthropic Claude via `@anthropic-ai/sdk`, called only from server-side API routes (coming next)
- Deployed on Vercel

## Design decisions

- **JSON files instead of a database.** The data is small, read-only, and easy to show in an interview.
  In a real deployment these would be calls to the plan's member, benefits, and provider directory systems.
- **Plain Tailwind, no component library.** Fewer dependencies and every piece of UI is visible in the code.
- **Stateless API.** Vercel servers don't remember anything between requests, so the browser sends the
  transcript and conversation state with every message and gets the updated state back. No database needed.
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
