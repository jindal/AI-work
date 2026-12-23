# AI Work · Ritika Jindal

I'm Ritika Jindal, a Senior Product Manager in Bengaluru with ~9.5 years across engineering (Samsung R&D) and product, and an MBA from IIT Delhi.
At Gainsight I build AI products for customer success teams, including Copilot, MCP, Agent Studio, the AI Account Briefer and the Slack AI agent.

This repo holds hands-on AI projects I've built to explore how agents, retrieval and LLM-powered tools work in practice.

🌐 **Personal website:** [jindal.github.io/AI-work](https://jindal.github.io/AI-work/)

## Projects

### [CSM Meeting Prep Agent](csm-meeting-prep-agent/)
An agent that reads a CSM's calendar, spots upcoming customer calls, and researches each account across Gainsight, Slack and Gmail.
It writes a one-page HTML prep brief with talking points, risks and opportunities, where every claim links back to its source. [See a sample brief →](https://jindal.github.io/AI-work/csm-meeting-prep-agent/sample_brief.html)

### [Resume ↔ JD Matcher](resume-jd-matcher/)
A web app that scores how well a resume fits a job description, with a scorecard of strengths, gaps and a clear recommendation.
It then suggests edits you can accept or skip and gives back a tailored resume in the original PDF's format. [Open the app →](https://jindal.github.io/AI-work/resume-jd-matcher/)

### [Applied Job Tracker (Chrome extension)](job-tracker-extension/)
A Chrome extension that logs a job application in one click, even when the company never sends a confirmation email.
A local open-weight model (Gemma via Ollama) reads the page, falling back to a screenshot when the text isn't enough, and saves the company, role and location to a Google Sheet tracker with a duplicate check. Nothing leaves the laptop except the saved row.

### [RFP Brief](rfp-brief/)
A tool that turns an RFP package of Word and Excel files into a one-page brief an Account Executive can read on a phone in about 5 minutes, with every fact linked to its file and section, or Excel tab and row.
It learns each AE's preferences from their feedback, writes a separate note for each colleague (Solutions Engineer, Proposal Manager, Deal Desk, Legal), and runs five automatic checks on every brief. Code reads the files and checks every fact; Claude writes.

- [Try the live prototype →](https://claude.ai/artifact/PBGeJ7KT5qg1GUW8s4Ei9T)

### [Procurement Copilot](procurement-copilot/)
A prototype that takes a category buyer from "I need boxes" to a defensible award: an AI co-pilot drafts the RFQ, then Claude reads five vendor replies in five formats (an Excel in the vendor's own layout, a letterhead PDF, a Word letter in USD, a phone photo and a one-line email) and maps them to the same 30 lines.
Code converts every price to one basis and records each step, uncertain cells go to a review queue, and an analyst agent answers award questions (splits, vendor caps, FX what-ifs) through a tested award engine. Claude reads and reasons; code does the maths. [See screenshots →](procurement-copilot/#screenshots)

### [Agent Exchange](agent-exchange-case-study/)
A product case study for SecurityTestware: a trusted marketplace where security teams find, trust, run and pay for AI agents from SecurityTestware, MSSPs and partners, balancing an open ecosystem against the risk of agents acting inside customers' security tools.
It covers market research, personas and scope, buyer and builder experiences with clickable mockups and walkthrough videos, system design, pricing and revenue share, and a gated soft launch. [See the mockups and videos →](agent-exchange-case-study/)

### [Natural-language workflow builder](onboarding-workflow-builder/)
A product case study for an AI workflow builder in a fictional IT service desk, Helix Service Desk: an admin describes new-hire onboarding in plain words, and the assistant, Pilot, drafts it and asks only what it can't find.
She reviews each step with a logic preview, tests it on synthetic hires with edge cases from her own data, deploys to one department first and rolls back in one click. AI drafts; plain code checks it; the live workflow runs with no AI.

- [Try the live prototype →](https://jindal.github.io/AI-work/onboarding-workflow-builder/prototype/)
- [See the flow in screenshots →](onboarding-workflow-builder/#the-flow-screen-by-screen)

### [Personal website](https://jindal.github.io/AI-work/)
My portfolio site, hosted on GitHub Pages from this repository (`index.html`).
It covers my background, the AI products I've worked on, and how to get in touch.
