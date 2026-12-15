# QuoteDesk: Kill the Quote Spreadsheet

A product prototype for AI-assisted procurement. A buyer drafts an RFQ with an AI co-pilot. Five vendors reply in five messy formats. The system reads every reply, lines them up on one comparison basis, flags what it isn't sure about, and lets the buyer ask questions in plain English, all the way to a defensible award.

**Live demo:** https://claude.ai/artifact/DZ2PJNCBDKbC1DPzCMHy5X (runs inside Claude; AI calls use the viewer's Claude account)

## The flow

| Step | What happens | Where the AI is |
|---|---|---|
| 1. Draft RFQ | The buyer types or speaks the need; the co-pilot builds lines, quantities, terms and a questionnaire from the item master | Claude agent with tools that edit the RFQ |
| 2. Vendor replies | Excel, PDF, Word, photo and email replies are read as they are and mapped to our 30 lines | Claude reads text plus images (vision) and returns structured JSON with source, evidence and confidence |
| 3. Compare & review | 30 × 5 grid in ₹ per our unit, ex-GST, landed. Click any cell for its origin and every conversion step. Review queue and clarification emails | Code does all maths; Claude drafts the emails |
| 4. Ask the data | Plain-English questions return text, tables, charts and an Excel export, each with "show working" | Claude calls `query` or `award_scenario`; code computes |

**Stubbed (per the brief):** email delivery, inbox, login, database. **Real:** RFQ drafting, extraction, reasoning and analysis.

## Files

```
index.html          the whole app: UI, file readers, normalisation, award engine, AI calls
make_data.py        generates the fabricated dataset (run: python3 make_data.py)
data/buyer_data.json            Sunrise Foods' records: 30-item master, last year's prices, questionnaire
data/vendor_replies/            the five replies, each built to test specific edge cases
  1_shree_balaji_quote.xlsx     own layout, codes and row order; sizes in inches; per 1,000 pcs; GST extra
  2_om_corrutech_quote.pdf      letterhead; 4% discount only in a footnote (needs > ₹1 Cr); 27/30 lines; expired ISO cert on page 2
  3_pacific_board_offer.docx    prices in prose; USD; GST-inclusive; per hundred and per MT units
  4_ganesh_ratecard_photo.jpg   angled phone photo; per 100 pcs; pen correction; coffee stain; no ISO
  5_sai_packers_email.txt       "₹42/kg for the 5-ply, 38 for the 3-ply, rest same as last year, freight extra"
NOTE.md             one-page note: decisions, what was left out, the better problem
```

## Where to look in `index.html`

- `extractionPrompt()`: what Claude is asked to read, and the rule that it must not convert or calculate
- `normCell()`: the deterministic conversion pipeline (pack size → FX → GST → per-kg-to-per-box → freight → discounts), recording each step
- `quality()`: the quality rule, including contradiction detection
- `scenario()`: the award engine (cheapest eligible per line, share cap, conditional discounts, FX what-ifs)
- `rfqTools()`: the co-pilot's 3 tools (`get_buyer_context`, `set_rfq_details`, `edit_lines`)
- `askTools()`: the analyst's 2 tools (`query`, which looks up and optionally shows a table, chart or Excel; and `award_scenario`)

## Running it outside Claude

The AI calls go through the Claude artifact runtime (`claude.use("sample")`). To run it standalone, serve the folder (`python3 -m http.server`) and replace the `AI()` call with a call to the Anthropic API. Everything else is plain browser JavaScript, using SheetJS, mammoth, pdf.js and AlaSQL from public CDNs.
