# Procurement Copilot: one-page note

## What I built

Procurement Copilot takes a category buyer from "I need boxes" to a defensible award in four steps: draft the RFQ with a co-pilot, read five messy vendor replies, compare them on one basis, and ask the data questions. The demo is a ₹4 crore corrugated-packaging contract: 30 lines, 5 vendors replying as Excel, a letterhead PDF, a Word letter in USD, a phone photo and a one-line email.

**The AI reads and reasons; code does the maths.** Claude reports what each vendor quoted, where it found it and how sure it is. Deterministic code then does every conversion and records each step, so every number on screen can be clicked back to its source.

**AI in the product:** 2 agents with 5 tools in total (an RFQ co-pilot with 3, an analyst with 2), plus two fixed AI calls (reading replies with vision, and drafting vendor clarification emails). Delivery, inbox, login and storage are stubbed.

## What I decided, and why

1. **One comparison basis:** ₹ per our unit, excluding GST, delivered to Chakan. GST comes back as input credit; otherwise a GST-inclusive quote looks 18% dearer than it is.
2. **Missing is never zero.** "Declined", "not quoted", "same as last year but unresolvable" and "can't compare" are separate states, with coverage shown per vendor (Om: 27 of 30).
3. **Assumptions are buyer controls:** exchange rate, freight % when a vendor says "freight extra", GST rate, and the box weight used to turn ₹/kg into ₹/box.
4. **Review by exception.** Low-confidence reads (a handwritten correction, a stain), inferred matches and carried-forward prices go to a queue, and one click drafts the vendor clarification email. The buyer checks about 50 cells instead of retyping 150.
5. **Contradictions go to the buyer as flags.** Om answers "ISO: Yes" but its attached certificate expired in 2025, so it is marked Conflict. Om's footnote discount stays conditional and is applied only in awards that cross ₹1 crore.
6. **Agents only where the path is uncertain.** Drafting and analysis are agents. Reading is a fixed call, so the same file is read the same way every time. The drafting agent can edit; the analyst is read-only.
7. **The analyst never does arithmetic in its head.** Every figure comes from a query or a tested award engine (cheapest eligible per line, vendor-share cap, FX what-ifs), and each answer has "show working" for validation.
8. **Irreversible steps stay human.** The AI drafts the RFQ; a person clicks Send.

## What I deliberately left out

- Real email in and out, a vendor portal, login, and a persistent database (stubbed plumbing; a Gmail draft shows what the vendor receives)
- ERP and PO creation, approvals, and negotiation rounds
- Line-level freight quotes, and currencies other than USD
- One unified chat across all steps: today drafting and analysis are two screens
- Learning from buyer overrides, so a vendor's quirks aren't flagged again next time
- The 4 steps could have been integrated into 1
- Regional language support/testing
- Voice input beyond the RFQ co-pilot
- Security and governance checks; guardrails
- Using a simpler Claude model to read vendor responses, falling back to the vision model if the content is not clear

## The better problem

In this run, extraction worked on all five formats. Two harder problems showed up behind it.

1. **"Is it really the same item?"** Balaji's box says only "Printed" where we asked for 2-colour export print; Om's 5-ply gives no paper weight. Comparing on price alone rewards a quiet spec downgrade. Next: flag every spec gap and estimate what it is worth.
2. **Closing the clarification loop.** Each ambiguity can mean days of phone calls. The system should send the question, read the vendor's answer, update the cell, re-run the award and show the buyer what changed. That is where the days in a sourcing cycle go.
