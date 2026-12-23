# PRD: Natural-language onboarding workflows in Helix Service Desk

*Product case study · December 2026. Helix Service Desk and its assistant Pilot are fictional names for a mid-market IT service management product.*

## 1. Problem

Employee onboarding is the most common cross-team workflow in an IT service desk. HR starts it, IT provisions accounts and devices, managers approve access. Admins build it today in a visual workflow builder, node by node.

- **Slow to build:** simple steps need hand-written API calls, logic is copied node by node because there is no "go to" step, and setup takes weeks to learn.
- **Hard to trust:** complex flows are hard to visualize and debug, and there is no way to test against real-looking cases before go-live.
- **Risky to deploy:** actions like creating Azure AD users run with the connecting account's permissions, and there is no control over who can build or run a workflow.

For this case we assume Helix has no prompt-to-workflow builder yet. The one existing piece we build on is an MCP gateway, which connects Helix to outside systems and AI tools.

**Problem statement:** Admins can describe onboarding in a sentence, but cannot get from that sentence to a workflow they trust in production without days of building and no safe way to test.

## 2. Persona

**Priya, Helix admin** at a 1,500-person mid-market company.

- Owns all Helix configuration alongside service desk work. No developers.
- Gets requests from IT and, more and more, from HR.
- Measured on onboarding SLA (laptop and accounts ready on day 1) and on not breaking things.
- Comfortable with the visual builder, wary of AI that acts on identity systems without her seeing what it will do.

**Secondary:** HR operations partner, who requests the workflow and owns the onboarding form. Not a builder in this release.

## 3. Goals and non-goals

**Goals**

- Prompt to production-ready onboarding workflow in under 1 hour (a target to validate with early users, not a measured baseline).
- Admin understands and approves every action before it runs.
- No workflow reaches all employees without passing tests and a scoped rollout.

**Non-goals**

- A drag-and-drop canvas or a hand-off to the old visual builder. Admins edit the draft by chat or by changing a step's fields.
- Letting HR or business users build workflows (a separate, no-code app builder problem).
- Offboarding, which follows in a later release on the same foundation.

## 4. Key workflows

1. **Describe:** Priya types, "When HR marks a new hire, create their Azure AD account, assign a laptop by department, add them to Slack, and ask the manager to approve software access."
2. **Clarify:** Pilot asks only what it can't infer, such as which laptop per department, who approves if the manager is on leave, and what to do if no laptop is in stock.
3. **Review:** the draft shows as readable steps and a flow diagram. Each step explains what it does, which system it touches and with what permission. Missing connections are flagged.
4. **Test:** dry run against sample hires, including generated edge cases (missing manager, duplicate email, out-of-stock device). Pass or fail per step, with nothing written to real systems.
5. **Deploy:** choose scope (one department first), set who can edit and run it, publish as version 1.
6. **Monitor:** run history, failures explained in plain language, one-click rollback to an earlier version.

## 5. Building on what Helix has

| Need | Approach |
|---|---|
| Actions in other systems (Azure AD, Slack, asset tools) | **Uses the MCP gateway**, which exists today |
| Context for the AI | Helix data already there: service catalog, assets, onboarding form fields |
| Prompt to workflow | New |
| Step explanations and guidance | New |
| Run analytics | New |

**Built new in this proposal:** the prompt-to-workflow builder, clarifying questions, step explanations with permissions, sandbox testing with generated edge cases, scoped rollout, versioning and rollback, build and run permissions, audit log.

**Role of the MCP gateway:** every action that leaves Helix goes through it, so the gateway is the single place to enforce least-privilege scopes, dry-run mode in tests and the audit trail.

## 6. How the AI interacts

- **AI drafts, admin decides.** Pilot never publishes or changes a live workflow on its own.
- **Ask before assuming.** If a step is ambiguous, Pilot asks. If it makes an assumption, it labels it on the step for review.
- **Explain every step** in plain language, with the system and permission used.
- **Show confidence where it matters.** Steps Pilot is unsure about (low match to a known action or field) are highlighted and must be confirmed.
- **Edit by talking or clicking.** "Skip Slack for contractors" updates the draft, and the change is shown as a diff.
- **Fail clearly.** If Pilot can't map a request to an available action, it says so and offers the closest action or a manual edit of that step.

### How it works behind the scenes

An LLM-based agent drafts the workflow, but plain code checks it and a normal workflow engine runs it, so live runs are predictable and auditable.

```mermaid
flowchart LR
  A[Context<br/>prompt, form fields,<br/>MCP actions] --> B[Draft<br/>LLM builds trigger,<br/>conditions, actions]
  B --> C{Validate<br/>rules, not AI}
  C -- unsure or flagged --> D[Clarify<br/>question to admin]
  D -- answer --> B
  C -- clean --> E[Review and test<br/>admin approves,<br/>dry run passes]
  E --> F[Run<br/>workflow engine via<br/>MCP gateway, no LLM]
```

1. **Context:** the agent gets the admin's prompt, Helix data (onboarding form fields, departments, laptop models) and the list of actions the MCP gateway exposes, each with its inputs and required permission.
2. **Draft:** the LLM turns the prompt into a structured workflow (trigger, conditions, actions), using only actions from that list.
3. **Validate:** a rules-based validator, not AI, checks the draft against the schema: unknown fields, missing inputs, steps with no connected system, logic gaps.
4. **Clarify:** anything the model was unsure of, or the validator flagged, becomes a clarifying question instead of a guess. The answer goes back into the draft.
5. **Review and test:** the admin approves the steps and the dry run must pass.
6. **Run:** once published, the workflow engine runs the saved steps through the MCP gateway the same way every time. No LLM is involved at run time.

## 7. Guardrails

- **Least privilege:** each action declares the scope it needs, and the admin approves it. No shared god-mode credentials.
- **Test before publish:** a workflow can't go live until it passes a dry run, including at least one edge case.
- **Scoped rollout:** first publish is limited to a department, then expanded.
- **Versioning and rollback:** every publish is a version, and rollback is one click.
- **Build and run permissions:** admins choose who can edit, publish or trigger the workflow.
- **Audit log:** who prompted, what Pilot generated, what was edited, who approved, every run.
- **Sensitive actions need approval:** creating accounts or granting admin rights can require a human approval step at run time.

## 8. Trade-offs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Ambiguity | Ask a few clarifying questions | Generate immediately with defaults | Wrong defaults on identity systems are costly; 2 to 3 questions take under a minute |
| Conditions | Natural-language conditions with a structured preview | Rules only | Handles varied phrasing, while the preview keeps logic checkable |
| Builder | Edit by chat and step fields in one builder | Hand off to the old visual builder | One place to build and edit; no jump to an older tool mid-task |
| Testing | Mandatory dry run | Optional | Slower first publish, far fewer bad go-lives |
| Rollout | Scoped first publish | Publish to all | A small delay in exchange for a smaller blast radius |

## 9. Success metrics

- **Primary:** median time from prompt to first live version.
- Share of drafts published with few or no manual edits.
- Share of workflows that pass tests on the first run.
- Rollbacks and failed runs per 100 runs in the first 30 days.
- Onboarding requests completed without manual IT work.
- **Business:** accounts adopting a second workflow, and AI agent session usage.

## 10. Milestones

| Milestone | Scope | Uses |
|---|---|---|
| **M1: Draft and clarify** | Prompt to structured workflow, clarifying questions | MCP gateway's list of available actions |
| **M2: Review and explain** | Readable steps, flow diagram, permissions and missing connections flagged, edit by chat | MCP gateway action scopes |
| **M3: Test safely** | Dry runs on sample hires, generated edge cases, pass or fail per step | MCP gateway in dry-run mode |
| **M4: Deploy with control** | Scoped rollout, build and run permissions, versioning, rollback, audit log | MCP gateway for permissions and audit trail |
| **M5: Monitor and improve** | Run history, plain-language failure reasons, improvement suggestions | MCP gateway run logs |

**Prototype scope:** M1 to M5 for the onboarding workflow, all clickable.

## 11. Open questions

- Later, not in this prototype: HR can request a workflow change in plain language and route it to the admin for approval.
- Decided: tests use synthetic hires generated from the onboarding form's fields and the company's real departments, roles and laptop options, never real employee records. In dry-run mode the MCP gateway returns simulated responses, so nothing is written to Azure AD or Slack.
- Which actions count as sensitive by default and always need a run-time approval?
