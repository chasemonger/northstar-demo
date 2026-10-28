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

Step 1 of the build: project scaffold, shared header, placeholder screens, and synthetic data.
The chat, agent desktop, and dashboard features come next.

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
  components/         Reusable UI pieces (Header, PageHeader, Placeholder)
  lib/types.ts        TypeScript shapes of the data
  lib/data.ts         Typed imports of the JSON data
```

## Tech stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Anthropic Claude via `@anthropic-ai/sdk`, called only from server-side API routes (coming next)
- Deployed on Vercel

## Design decisions

- **JSON files instead of a database.** The data is small, read-only, and easy to show in an interview.
  In a real deployment these would be calls to the plan's member, benefits, and provider directory systems.
- **Plain Tailwind, no component library.** Fewer dependencies and every piece of UI is visible in the code.
- **Synthetic data only.** Phone numbers use the reserved 555-01xx range, and addresses use invented street names.
