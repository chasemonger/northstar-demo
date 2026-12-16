# Northstar Health Plan: AI Contact Center Demo

An AI assistant working inside a health plan contact center. It resolves routine member contacts on its own,
reaches out to members before they call, and hands the hard conversations to a human agent with full context,
while a leader dashboard shows what it's worth.

**Live demo:** https://northstar-demo-psi.vercel.app · Built by Chase Monger with Claude Code

> Northstar Health Plan is fictional. All members, IDs, addresses, and phone numbers are synthetic.

---

## The business problem

**Northstar Health Plan** is a regional Medicaid and ACA plan with ~600K members and a ~110-agent contact center.
Its phone queue is clogged with routine contacts: replacement ID cards, benefits questions, refills, care-gap
reminders. That means long hold times for members with real problems, a cost of $6–8 per call, and quality
outreach (overdue screenings) that underperforms because agents have no time for it.

The pitch: let an AI assistant, **Nova**, take the routine contacts end to end over chat and text. Keep people
for the conversations that need judgment, and give those agents the context so the member never repeats
themselves. Then show leadership the numbers.

## The three flows

| # | Flow | What happens | What it proves |
|---|---|---|---|
| 1 | **Replacement ID card** (happy path) | Member asks for a new card → Nova verifies member ID + date of birth → confirms the mailing address → orders the card → gives a confirmation number | Routine contacts can be **contained** with no human, safely |
| 2 | **Care-gap outreach** (proactive) | Nova texts a member overdue for a colorectal screening → member replies with date of birth → Nova explains the covered options and finds in-network clinics near their ZIP | AI can **create** value, not just deflect calls; STOP/HELP are honored like a real SMS program |
| 3 | **Escalation** (unhappy path) | Member asks a clinical question or for a person → Nova does **not** give medical advice, and asks for member ID + date of birth so the agent has their information ready → once verified, the handoff completes → the agent desktop shows the transcript, an AI summary, the member snapshot, and suggested replies. Emergencies and frustrated members skip verification, and a member who declines is handed off anyway | The AI knows its limits, and the **handoff is warm**, not a cold transfer |

**Try it:** the landing page walks through all three with exactly what to type. Test member: Dana Whitfield,
`NSH-100101`, date of birth `04/12/1991`. For the handoff, open `/member` and `/agent` side by side in the same
browser (the landing page's **Open both windows** button does it in one click).

### The four screens

| Route | Who it's for | What's on it |
|---|---|---|
| `/` | Someone opening the link cold | The problem in one line, three guided scenarios, side-by-side setup, Reset demo |
| `/member` | The member | Phone-style chat with Nova, plus a presenter panel showing every tool call behind the scenes |
| `/agent` | The contact center agent | Escalation queue, transcript, Nova's summary, member snapshot, AI-suggested replies |
| `/dashboard` | The contact center leader | Containment rate, agent hours saved, escalations by reason, outreach funnel, ROI calculator |

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (one presenter, several windows)"]
        M["/member<br/>chat UI"]
        A["/agent<br/>agent desktop"]
        D["/dashboard<br/>KPIs + ROI"]
        S[("localStorage<br/>demo store")]
        M <--> S
        A <--> S
        D --> S
    end

    subgraph Server["Next.js API routes on Vercel (stateless)"]
        CR["/api/chat<br/>validate · STOP/HELP · rate limit"]
        R{"getResponder()"}
        CL["Claude responder<br/>tool-use loop"]
        SC["Scripted responder<br/>demo mode / fallback"]
        TE["Tool executor<br/>rules enforced in code"]
        AA["/api/agent/*<br/>snapshot + suggested replies"]
        DATA[("/data/*.json<br/>members · benefits · providers")]
    end

    API(["Anthropic API<br/>Claude Haiku"])

    M -- "transcript + state" --> CR
    CR --> R
    R -- "key present, under limit" --> CL
    R -- "no key, throttled, or Claude error" --> SC
    CL <--> API
    CL --> TE
    SC --> TE
    TE --> DATA
    A --> AA
    AA <--> API
    AA --> DATA
```

**In one paragraph:** the browser sends the conversation to `/api/chat`. A responder decides what Nova says:
Claude with tool use when it's available, or a keyword script when it isn't, so a live demo never dies on stage.
Both responders run every action (verify, look up benefits, order a card, find providers, escalate) through one
**tool executor** that enforces the safety rules in code. Screens share state through `localStorage`, which
fires an event in every other window of the same browser, so a handoff on `/member` appears on `/agent`
instantly with no backend.

### How Nova decides what to say

1. Send Claude Nova's system prompt, the conversation, and five tools: `verify_member`, `get_benefits`,
   `order_id_card`, `find_providers`, `escalate_to_agent`.
2. If Claude asks for tools, the server runs them through the executor and sends the results back. Repeat.
3. When Claude answers in text, that's Nova's reply.
4. Guardrails: at most 5 tool rounds per message, `max_tokens` 1024, a 15-second timeout. Any error, refusal, or
   cut-off reply falls back to the script for that message, and the UI shows **Demo mode** instead of **Live AI**.

### Rules enforced in code, not just in the prompt

The prompt tells Nova the rules; the important ones don't depend on the model obeying them.

- `get_benefits`, `order_id_card`, and `find_providers` (on outreach) **refuse until identity is verified**.
- `order_id_card` takes **no member ID**. It always uses the verified member, so it can't be pointed at someone else.
- The **2nd failed verification escalates automatically**. If the member had already asked something that needs a
  person (a clinical question, say), that stays the escalation reason; otherwise it's "couldn't verify identity".
- **Verify before handoff.** `escalate_to_agent` for an unverified member doesn't escalate. The executor saves a
  `pendingEscalation` (reason + summary) and tells Nova to verify first. When `verify_member` succeeds, the
  code completes the handoff itself, so the agent opens the chat with the member's record already there.
- **Verification never blocks the member.** If they decline or don't have their ID, they're handed off unverified. Nova's
  "they declined" flag only counts once the member has been asked, or if their own words back it up, so
  the model can't use it to skip asking. After two unanswered asks, the handoff goes ahead.
- **Emergencies and frustration skip verification.** A possible emergency is caught by either Nova's flag or a phrase
  list in code (`signals.ts`), and the reply leads with calling 911.
- On outreach, `verify_member` always checks against the member we texted, and the care-gap details only come
  back *inside* a successful verification, so there's nothing to leak beforehand. The first text says only
  "a preventive screening", never which one, because texts show on lock screens.
- **STOP and HELP** are plain string matching before any AI runs, and STOP is honored even from a rate-limited IP.
- Dates of birth are masked on every screen and in the tool trace.

### The agent handoff

`waiting` → (agent sends first message) → `connected` → (agent closes) → `closed`. The agent sees Nova's summary
(written by Nova when it escalated), how identity checks ended (**Verified**, **Declined verification**, **Failed
verification**, or **Not verified** for immediate handoffs), a member snapshot built on the server (age, not date of birth; only for
verified members), and three suggested replies from Claude using structured JSON output. For clinical
questions the suggestions route to the nurse line instead of asking about symptoms.

### The dashboard and ROI

Headline numbers are a **simulated 30-day pilot baseline plus this demo session**, always labeled as such, with the
split one hover away. Because one demo chat barely moves a 4,800-conversation rate, a "This demo session" strip
shows live numbers on their own. The ROI calculator writes out every step of the math with the current inputs
(defaults: 1.2M contacts × 45% routine × 60% containment × $7 → **$2.24M net/year, 26 FTEs of agent time freed**),
and includes a staffing sanity check: if the inputs imply more agents than Northstar has, it turns amber.

---

## Key design decisions

| Decision | Why | Tradeoff |
|---|---|---|
| **Model for judgment, code for guarantees** | Claude decides intent (is this a refill question or a clinical one?). Code enforces anything that must always hold: verification, escalation after 2 failures, STOP | Two places to look for behavior; the README and comments say which rule lives where |
| **Scripted fallback with the same tool executor** | A live demo can't die because of an API outage or a missing key. Sharing the executor means state, traces, and safety rules are identical in both modes | The script only covers the three flows; benefits questions need live mode |
| **Hand-written tool-use loop** | Tools need to update conversation state (verified, escalated), and a short explicit loop is easy to put guardrails on and explain | More code than the SDK's tool runner |
| **Claude Haiku at low effort** | Chat needs fast, short replies; a public link needs to be cheap | Less nuance than a larger model; good enough for constrained, tool-grounded replies |
| **Stateless API, state round-trips through the browser** | No database to run; works on Vercel's serverless functions | The browser could tamper with "verified" (see tradeoffs) |
| **localStorage for shared demo state** | Live cross-window updates with zero infrastructure, for a single-presenter demo | Only works within one browser |
| **JSON files instead of a database** | Small, read-only, easy to show in an interview | Stands in for the plan's member, benefits, and provider directory systems |
| **Baseline and live numbers always labeled** | Mixing fake and live numbers without saying so would undercut the pitch the moment someone asked | Slightly busier dashboard |
| **No chart or component libraries** | Horizontal bars are a few `div`s; fewer dependencies, every pixel visible in the code | Hand-built UI to maintain |

### Known tradeoffs (acceptable for a demo, not for production)

- **Conversation state is trusted from the browser.** Someone with dev tools could mark themselves verified.
  Fine with fictional members; a real deployment keeps state server-side (below).
- **The rate limit is per server instance.** On Vercel that's per function instance, not global. It's a cost
  guardrail alongside a monthly spend limit in the Anthropic Console, not a security control.
- **A chat in progress counts as contained**, unless it's waiting to verify before a handoff. Real reporting would only count closed conversations with an outcome.
- **Some handoff signals still rely on the model.** Nova decides whether a message is frustrated or clinical in live mode.
  The code controls what happens next, not whether Nova notices.
- **Falling back mid-conversation can restart a flow**, because the script doesn't know where Claude was. Safety
  rules still hold in both modes.

---

## What I'd do next for a real deployment

**1. Integrate with the CCaaS platform instead of building a queue.**
The agent desktop here is a stand-in. In production Nova would sit in front of the plan's contact center
platform (Genesys Cloud, NICE CXone, Five9, Talkdesk, Amazon Connect…) through its digital messaging and
bot-connector APIs: the platform owns channels (web chat, SMS, voice via speech-to-text), routing, queues, and
agent desktops. Escalation becomes a handoff with the summary and intent attached as conversation attributes, so
routing can send clinical questions straight to the nurse line and the agent sees Nova's summary in their own
desktop. Suggested replies become an agent-assist widget, and the dashboard reads the platform's reporting data.

**2. Authenticate members and keep state on the server.**
Start the chat from the logged-in member portal or app where possible, so identity is known up front. Otherwise
verify with more than ID + date of birth (e.g. a one-time code to the phone on file). Keep conversation state
in a server-side session store keyed by a random ID, set "verified" only on the server, and lock out repeated
failed checks per member and per device.

**3. Handle PHI properly.**
A signed BAA with every vendor that touches PHI, including the model provider and hosting. Minimum-necessary data:
the model gets only what a tool returns for the current task, never the whole member record. Encryption in
transit and at rest, an agreed retention policy for transcripts, redaction of identifiers in logs, and an audit
trail of every tool call (who was verified, what was ordered, by whom). Outreach consent tracked per member
under TCPA rules, with STOP writing to the plan's system of record.

**4. Evaluate before every change, and keep measuring after.**
There are no automated tests in this demo. For production I'd build an evaluation set of a few hundred
conversations (real, de-identified contacts plus adversarial ones) and run it in CI on every prompt or model change:

- **Deterministic checks:** never ordered a card without verification, never stated a confirmation number,
  benefit, or provider that wasn't in a tool result, always escalated after 2 failed attempts.
- **Graded checks** (rubric plus a model grader, spot-checked by people): did it refuse clinical advice, was
  the escalation reason right, was the tone warm and plain-language.
- **Red-teaming:** prompt injection in member messages, attempts to get another member's details, medical
  questions phrased as benefits questions.

After launch: containment, escalation accuracy, and CSAT by intent, plus weekly human review of a sample of
transcripts with QA scorecards, the same way contact centers already QA their agents.

**5. Operate it like a production service.**
Observability on latency, fallback rate, tool errors, and cost per conversation; a global rate limit and spend
alerts; a staged rollout (one intent, a slice of traffic) with an instant kill switch to route everything to agents.

---

## Running locally

Requires Node.js 20+.

```bash
npm install
cp .env.local.example .env.local   # then add your ANTHROPIC_API_KEY (optional)
npm run dev
```

Open http://localhost:3000. Without an API key the app runs in **demo mode** (scripted replies); with one, the
chat header shows **Live AI**.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | No | — | Enables live mode. Never committed; set in `.env.local` locally and in Vercel's environment variables when deployed |
| `ANTHROPIC_MODEL` | No | `claude-haiku-5-5` | Which Claude model Nova and agent assist use |

**Cost guardrails for the public link:** 20 messages per IP per 5 minutes use Claude, after that the script
answers, and after 60 requests are refused. Conversations are capped at 40 messages, replies at 1,024 tokens. Set a
monthly spend limit in the Anthropic Console as the backstop.

## Project layout

```
data/                     Synthetic data: the "backend systems" Nova's tools query
  members.json            8 members across both plans (NSH-100103 has an overdue screening)
  benefits.json           Northstar Medicaid Care and Northstar Silver 70 (ACA)
  providers.json          15 in-network providers across the Twin Cities
  zip-codes.json          ZIP centroids for "near me"
  seed-escalations.json   3 past escalations so the agent queue isn't empty on a cold open
  dashboard-baseline.json Simulated 30-day pilot numbers
src/
  app/                    One folder per route; api/chat and api/agent/* are the server routes
  components/             Header, Footer, buttons; chat/, agent/, dashboard/ hold each screen
  lib/
    responder/            Everything that decides what Nova says
      index.ts            Picks Claude or the script, handles fallback
      claude.ts           Claude tool-use loop
      prompt.ts           Nova's system prompt (the rules)
      scripted.ts         Demo-mode script
      tool-executor.ts    Runs tools and enforces the rules in code (shared by both)
      signals.ts          Emergency and "I don't have my ID" phrases, matched in code
      sms-keywords.ts     STOP / HELP, handled before any AI
    agent-assist/         Member snapshot + suggested replies (Claude, with scripted fallback)
    tools.ts              Data lookups over /data
    demo-store.ts         Shared state in localStorage, synced across windows
    metrics.ts, roi.ts    Dashboard numbers and ROI formulas (pure functions)
    outreach.ts           The care-gap campaign content
    rate-limit.ts         Per-IP limits for the chat and suggestions routes
```

## Tech stack

Next.js (App Router) · TypeScript · Tailwind CSS · Anthropic Claude via `@anthropic-ai/sdk` (server-side only;
the key never reaches the browser) · deployed on Vercel. Built with Claude Code.
