# Agent Exchange · PM case study

A product case study I did for SecurityTestware, a threat-intelligence and security-automation company: design **Agent Exchange**, a trusted marketplace where SecurityTestware, its partners and its customers publish security AI agents, and where security teams find, trust, run and pay for them.

The core tension is **trust vs openness**. An exchange that is too closed stays a first-party catalogue; one that is too open becomes an attack path into customers' security tools. Every decision below is about getting the benefits of an open ecosystem without that risk.

## Links

| What | Link |
|---|---|
| Buyer experience: clickable mockups | [Open the mockups](https://claude.ai/artifact/GtjotMqMhQEKufN3VfznK9) |
| Buyer experience: 78-second walkthrough | [Watch on Google Drive](https://drive.google.com/file/d/1oa5LhEV-7y0EYOZl_kbg-EiX1JxLdyaR/view) |
| Builder experience: clickable mockups | [Open the mockups](https://claude.ai/artifact/LjC7AYBiu3oEi1nE8qcAg8) |
| Builder experience: 61-second walkthrough | [Watch on Google Drive](https://drive.google.com/file/d/1Gk1CN6yNRyH7Z0WC9bI3o-_5COMp8w8u/view) |

## What's in the 15-slide deck

| Section | The decision in one line |
|---|---|
| **Market research** | Competitors (Recorded Future, Microsoft Security Store, CrowdStrike AgentWorks, Palo Alto AgentiX, Google SecOps, Torq, Tines and others) either lock agents to their own stack or let anyone publish; the gap is a neutral, vetted, multi-publisher exchange for threat-intel work. |
| **Who it's for** | Three v1 personas: the SOC manager at an existing SecurityTestware customer (buyer), the MSSP/MDR provider (buyer and builder), and the ISAC as a curator that recommends reviewed agents to members. |
| **v1 scope** | Trust card, per-action autonomy (Off / Suggest only / Needs approval / Automatic), kill switch and audit log, strict separation between MSSP clients, review before listing, agents never see passwords. Not yet: open publishing, custom agent code, on-prem, agent chaining, staged rollouts. |
| **Success metrics** | North star: agents in active use per account. Targets per persona (60% try within 30 days, 80%+ analyst agreement, review under 3 weeks) and guardrails (0 incidents, 100% of actions audited). |
| **Buyer experience** | Discover → trust card → connect and set autonomy per action → one agent dashboard. No trial mode: trust is earned per action, backed by evidence shown next to each setting. Credits bought and left are visible throughout. |
| **Builder experience** | Define an agent in plain words or convert an existing SecurityTestware playbook → confirm exactly what each tool reads and changes → SecurityTestware review → publish → track. No code in v1; a test run on the publisher's own alerts in Suggest only. |
| **System design** | SecurityTestware runs every agent on its own engine (built on the OpenAI Agents SDK). The customer sets permissions once per agent; each run gets a short-lived signed permission pass checked from memory. One workspace per customer per agent, never shared, cleared after every alert. Reuses SecurityTestware's connectors, MCP server and Agent Hub controls. Honest about what's hard: prompt injection, data reaching the publisher's AI model, silent model changes. |
| **Pricing** | One currency, agent credits, priced per alert and bought on the existing SecurityTestware contract, with account and per-agent budgets. Publisher 90% / SecurityTestware 10% in year one, then 80 / 20; ISACs get a 3% referral from SecurityTestware's share. Publishers pay their own model costs. |
| **Soft launch** | Internal → design partners → private beta (~25 customers, 5 MSSPs, 1–2 ISACs, first 10 third-party agents from MSSPs converting playbooks) → wider, only once safety, value, builder, business and operations gates pass. |

## How I built it

I worked through the case section by section with Claude: research first, then decisions discussed in plain language, then mockups, then slides. The mockups are Claude design canvases; the walkthrough videos were rendered from screenshots of those mockups, with a highlight on each thing to look at and an original synthesized soundtrack.

*The case brief itself belongs to SecurityTestware and isn't included here.*
