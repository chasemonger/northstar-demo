# Northstar Health Plan — AI Contact Center Demo

## What this project is
A portfolio demo built by Chase, a solutions engineer / solutions consultant candidate. It shows an AI agent
working inside a health plan contact center. Hiring managers at contact-center AI companies (Cresta, Parloa,
NiCE, Genesys, LivePerson, Five9, Talkdesk) will click the live link and watch Chase present it as a customer pitch.

It must (1) actually work, (2) look polished enough to demo live, and (3) be simple enough that Chase can explain
every part of it in an interview.

## The fictional customer
**Northstar Health Plan** — regional Medicaid + ACA plan, ~600K members, ~110-agent contact center.
Pain: routine contacts (ID cards, benefits questions, refills, care-gap reminders) clog the phone queue,
hold times are long, cost per call is ~$6–8, quality outreach underperforms.

## The three screens
1. **Member view** (`/member`) — phone-frame chat UI. The member talks to "Nova," Northstar's AI assistant.
2. **Agent desktop** (`/agent`) — queue of escalated conversations; for the selected one: full transcript,
   AI-generated summary, member snapshot, and 2–3 AI-suggested replies the agent can send.
3. **Leader dashboard** (`/dashboard`) — containment rate, conversations handled, agent hours saved,
   escalations by reason, and an interactive **ROI calculator** (inputs: annual contact volume, % routine,
   expected containment %, cost per contact → annual savings and FTE hours freed).

Plus a landing page (`/`) that frames the story and links to all three, with a "Reset demo" button.

## The three demo flows
1. **Happy path — replacement ID card:** member asks for a new ID card → Nova verifies identity
   (member ID + date of birth) → confirms mailing address → orders card → gives confirmation number. No human.
2. **Proactive outreach — care gap:** from the dashboard (or landing page), trigger an outreach text to a member
   with an overdue screening → member replies → Nova finds in-network providers near their ZIP.
3. **Unhappy path — escalation:** member is frustrated and/or asks a clinical question (e.g. "should I stop
   taking my medication?") → Nova does NOT answer clinically, empathizes, verifies identity so the agent has the
   member's information ready, and hands off → conversation appears in the agent desktop with an AI summary and
   suggested replies. Emergencies and frustration hand off immediately.

## Tech stack (keep it simple)
- Next.js (App Router) + TypeScript + Tailwind CSS
- `@anthropic-ai/sdk`, called ONLY from server-side API routes (never from the browser)
- Model from env var `ANTHROPIC_MODEL`, default `claude-haiku-5-5` (cheap and fast for a public demo)
- Claude **tool use** for all lookups/actions: `verify_member`, `get_benefits`, `order_id_card`,
  `find_providers`, `escalate_to_agent`
- Synthetic data in `/data/*.json` (members, benefits, providers). No database.
- Shared demo state between screens (escalations, metrics) kept simple: client-side store persisted to
  localStorage, with a Reset button. This is a single-presenter demo, not a multi-user app.
- Deploy target: Vercel, from a GitHub repo.

## AI behavior rules (Nova's system prompt must enforce these)
- Never give medical or clinical advice; escalate instead.
- Never reveal member details before identity is verified.
- Escalate when: clinical question, member asks for a human, frustration detected, or 2 failed attempts.
- Verify before handing off a clinical question or a request for a human, so the agent has the member's information.
  Enforced in the tool executor. Never block the member: if they decline or don't have their ID, hand off anyway.
- Possible emergencies (tell them to call 911) and frustration hand off immediately, with no verification step.
- On a 2nd failed verification, keep the original reason if it already needed a person; otherwise (e.g. an ID card
  request) the reason is "failed_verification".
- Short, warm, plain-language replies (it's a text/chat channel).
- Only state facts that come from tool results; never invent benefits, providers, or confirmation numbers.

## Data and safety rules
- ALL data is synthetic. Never use real names, real member IDs, or real PHI. Show a small
  "Demo — synthetic data" label on every screen.
- The API key lives only in `.env.local` (local) and Vercel environment variables (deployed).
  `.env.local` must be in `.gitignore`. Never print or commit the key.
- Cost guardrails for the public link: cap `max_tokens`, simple per-IP rate limit on the chat route,
  cap conversation length.
- **Demo mode fallback:** if `ANTHROPIC_API_KEY` is missing or the API errors, the app falls back to scripted
  responses for the three flows so a live demo never dies on stage. Show a subtle indicator when in demo mode.

## How to work with Chase
- Chase is a strong product/program person learning to build with AI. Explain each change in plain English
  (2–4 sentences) after you make it: what changed and why.
- Work in small steps. After each step, tell Chase exactly how to test it (URL to open, what to type,
  what he should see).
- Ask before adding any new dependency beyond the stack above.
- After each working step, suggest a git commit with a clear message.
- Keep `README.md` current: what it is, how to run it, architecture overview, design decisions and tradeoffs.
- Prefer clear, readable code over clever code — Chase needs to be able to walk an interviewer through it.
- Visual quality matters: clean, modern, consistent design; it will be screen-shared to executives.
