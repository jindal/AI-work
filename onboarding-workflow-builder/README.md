# Natural-language workflow builder · PM case study

A product case study on one question: **how can an IT admin go from a sentence to a workflow she trusts in production?**

I designed an AI workflow builder for **Helix Service Desk**, a fictional IT service management product, with an assistant called **Pilot**. An admin describes new-hire onboarding in plain words, Pilot drafts it and asks only what it can't find, she reviews and tests it on synthetic hires, and it goes live one department at a time with one-click rollback.

**[▶ Try the live prototype](https://jindal.github.io/AI-work/onboarding-workflow-builder/prototype/)** (opens in any browser, no sign-in)

| What | Link |
|---|---|
| Clickable prototype | [Open it in your browser](https://jindal.github.io/AI-work/onboarding-workflow-builder/prototype/) · [source](prototype/) |
| PRD | [PRD.md](PRD.md) |
| 10-slide deck | [deck.pdf](deck.pdf) |

To run the prototype locally, open `prototype/index.html` in any browser. **Reset demo** at the top right starts over.

## The problem

Onboarding is the most common workflow that crosses teams: HR starts it, IT creates accounts and reserves a laptop, the manager approves software. Today an admin builds it node by node in a visual builder, which is:

- **Slow to build:** each outside system needs a hand-written API call, and logic is copied node by node.
- **Hard to trust:** complex flows are hard to see and debug, and there's no way to test on real-looking cases before go-live.
- **Risky to deploy:** actions like creating Azure AD users run with whoever connected the account's permissions, and nobody controls who builds or runs a workflow.

Generating a workflow from a prompt is the easy part. The hard part is **trust**: an admin judged on "laptop and accounts ready on day 1, and nothing broken" won't let AI touch identity systems until she can see, test and undo what it will do. Every decision below serves that.

## Who it's for

**Priya Sharma**, the only Helix admin at a 1,500-person company. She owns all the configuration on top of service desk work, has no developers, gets requests from IT and more and more from HR, and is wary of AI that acts before she sees what it will do. The HR partner who requests the workflow is a secondary persona and doesn't build in this release.

## The flow, screen by screen

### 0. Workflows home
The starting point: every workflow with its runs, success rate and hours saved, plus a short list of what needs a look.

![Workflows home](screenshots/01-home.png)

### 1. Describe
Priya writes onboarding the way she'd say it. As she types, Pilot shows what it understood: the trigger, each step, the system it would use, and where it will need to ask her something (amber).

![Describe](screenshots/02-describe.png)

**Why:** showing the interpretation live catches misunderstandings before a draft exists. If she names an app that isn't connected (say Jira) or asks for offboarding, Pilot says so up front instead of quietly dropping it.

### 2. Clarify
Pilot asks only what it couldn't find in her setup: which laptop each department gets, who approves when there's no manager, what to do if the laptop is out of stock. Every question has a suggested answer drawn from her data, and the right panel lists what Pilot assumed.

![Clarify](screenshots/03-clarify.png)

**Why:** a wrong default on an identity system is expensive, and three questions take under a minute. Asking beats guessing.

### 3. Review, with a logic preview
The draft reads as plain steps. Each line is tagged with where it came from: **You said**, **You answered**, or **Pilot assumed** (with the reason). A logic preview on the right shows every Yes/No branch, and tapping a box jumps to its step. Steps that need attention (an assumption to confirm, a missing permission) block testing until she resolves them.

![Review with logic preview](screenshots/04-review.png)

Missing permissions are granted in plain language, scoped to one step, and recorded in the audit log:

![Grant a permission](screenshots/04b-grant-modal.png)

**Why:** provenance tags turn "do I trust the AI?" into "do I agree with this line?", which is a question she can answer.

### 4. Edit by chat
"Skip Slack for contractors and give them an account that expires after 30 days" becomes a proposed change, shown as a diff. Nothing applies until she clicks **Apply**, the last change can be undone, and tests reset after any edit.

![Edit by chat](screenshots/05-edit-diff.png)

**Why:** one builder for chat and step fields, with no hand-off to the old canvas mid-task.

### 5. Test on synthetic hires
A dry run on made-up hires built from her real departments and laptops. Pilot picks edge cases from her own data and says why (for example, "7 of the last 60 onboarding forms had the Manager field empty"). Vikram Shah, who has no manager, fails at the approval step, and the trace shows exactly why. **Deploy stays locked** until every test passes.

![Test fails on an edge case](screenshots/06-test-fail.png)

Pilot suggests a fix (send the approval to the department head and tell HR the field is missing). She applies it and every test re-runs:

![All tests pass](screenshots/07-test-pass.png)

**Why:** a mandatory test gate with deliberately **no "accept the risk" button**. The first publish is slower, and bad go-lives are far rarer. Nothing is written to real systems: the MCP gateway returns simulated responses in dry-run mode.

### 6. Deploy with guardrails
One department first (recommended), with a note on how often it will run. She sets who can change the workflow, who can make a new version live (optionally two people), and what can start it.

![Deploy](screenshots/08-deploy.png)

![Publish confirmation](screenshots/08b-publish-modal.png)

**Why:** a scoped first publish keeps the blast radius small; build and run permissions are set before anything goes live.

### 7. Monitor and roll back
Three weeks later, version 2 added Sales and changed the email format, and two runs failed. Pilot spots the pattern in plain language and offers a rollback. Stat cards filter one list of runs; waiting approvals can be nudged or approved from the row; a card at the bottom shows how version 1 was built (time to live, questions asked, changes by chat, problems caught in testing).

![Runs page with a failure pattern](screenshots/10-monitor-failures.png)

![Roll back to version 1](screenshots/11-rollback.png)

![After rollback](screenshots/12-after-rollback.png)

**Why:** every publish is a version, failures are explained instead of logged, and going back takes one click.

## How it works behind the scenes

The AI helps only at build time. Plain code checks its work, and a normal workflow engine runs the result.

```mermaid
flowchart LR
  A[Context<br/>prompt, form fields,<br/>MCP actions] --> B[Draft<br/>LLM builds trigger,<br/>conditions, actions]
  B --> C{Validate<br/>rules, not AI}
  C -- unsure or flagged --> D[Clarify<br/>question to admin]
  D -- answer --> B
  C -- clean --> E[Review and test<br/>admin approves,<br/>dry run passes]
  E --> F[Run<br/>workflow engine via<br/>MCP gateway, no LLM]
```

1. **Context:** the prompt, Helix data (form fields, departments, laptops) and the actions the MCP gateway exposes, each with its inputs and required permission.
2. **Draft:** the LLM turns the prompt into a structured workflow, using only actions from that list.
3. **Validate:** a rules-based validator checks for unknown fields, missing inputs, unconnected systems and logic gaps.
4. **Clarify:** anything unsure or flagged becomes a question, never a guess, and the answer goes back into the draft.
5. **Review and test:** the admin approves the steps and the dry run must pass.
6. **Run:** the engine runs the saved steps through the MCP gateway the same way every time. **No LLM at run time**, so live runs are predictable and auditable, and every outside action passes one place that enforces scopes and keeps the audit trail.

## Key decisions and trade-offs

| Decision | We chose | Instead of | Why |
|---|---|---|---|
| Ambiguity | Ask 2 or 3 clarifying questions | Generating at once with defaults | Wrong defaults on identity systems are costly; the questions take under a minute |
| Run time | Saved steps on the workflow engine, no AI | An AI agent deciding each run | Live runs stay predictable and easy to audit |
| Editing | Chat and step fields in one builder | A hand-off to the old visual builder | One place to build and edit |
| Testing | Deploy locked until tests pass | Optional tests, or "accept the risk" | A slower first publish, for far fewer bad go-lives |
| Rollout | One department first | Publish to everyone | A small delay for a smaller blast radius |

**Not in this release:** a drag-and-drop canvas, HR building workflows themselves, and offboarding (next, on the same foundation).

## Success metrics

- **North star:** median time from description to live. Target under 1 hour, an assumption to validate with early users.
- **Is the draft good?** Questions Pilot asked, changes made by chat, problems caught in testing (shown on each workflow's runs page).
- **Is it safe live?** Rollbacks and failed runs per 100 runs in the first 30 days.
- **Is it worth it?** Onboarding completed with no manual IT work, accounts adopting a second workflow, AI agent session usage.

## How I built it

I worked through the case with Claude: research and problem framing first, then the PRD with scope decided before any design, then screen designs for each milestone, then the clickable prototype built milestone by milestone and reviewed by eye after each round, and finally the deck. The prototype is plain HTML, CSS and JavaScript with scripted AI responses (no backend), so it runs anywhere. The screenshots above were taken from it in headless Chromium.
