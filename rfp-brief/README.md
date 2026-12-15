# RFP Brief

A one-page RFP brief for Account Executives, readable on a phone in about 5 minutes.

When an Account Executive (AE) receives an RFP, it takes a long time to work out what matters: the deadlines, how responses are scored, the requirements that could rule the vendor out, and the unusual commercial terms. RFP packages often span several Word and Excel files. This prototype turns the whole package into a short, sourced brief, gets better for each AE as they use it, and writes a separate note for each colleague the AE pulls in.

Built in a timed product build exercise, for a fictional AE persona, "Daniel", and a fictional buyer's RFP package.

## What the AE gets

- **A one-screen brief:** what the buyer is buying, why now, and the next deadline.
- **Topics that open on tap:** Deadlines, Could knock us out, How they score, Buying groups, Deal Desk and Legal, Who you may contact, Anything unusual. Each line is short, opens to the full sentence on tap, and shows its source.
- **A source on every fact:** the file and section number (for example `RFP §4.1`, `Add. 1 §2.2`), or the Excel tab and row (`App B tab 4 row 5`). Tapping a source shows the original text with the quote highlighted.
- **Send to my team:** pick the Solutions Engineer, Proposal Manager, Deal Desk or Legal, and get a note with only what that person needs, by when, with sources. One tap copies it for email or Slack.
- **Learning per AE:** each AE has saved rules. The AE's feedback on a past brief becomes rules, and the Useful / Not needed / Always flag buttons on any line add more.

## Walkthrough

**Try it on Claude:** [RFP Brief artifact](https://claude.ai/artifact/PBGeJ7KT5qg1GUW8s4Ei9T). Sign in to claude.ai and allow the page to use Claude when asked.

Screens from a sample run on the fictional RFP package used in the exercise (buyer "Acme Co").

**1. The AE loads the RFP package and gets a one-screen brief.** It shows what the buyer is buying, why now and the next deadline. Every other topic is one tap away, with a one-line preview, so the AE chooses where to start.

<img src="screenshots/1-brief.jpg" alt="One-screen brief with topic headlines" width="360">

**2. Open a topic to see its lines; tap a source to check it.** Deadlines show time, time zone and days left, and flag dates an addendum moved. "Could knock us out" lists the buyer's Mandatory requirements with the buyer's own labels. Tapping a source opens the original text, with the quoted words highlighted, so the AE's team can verify any fact.

<img src="screenshots/2-deadlines-knockouts-source.jpg" alt="Deadlines, knock-outs and an opened source" width="360">

**3. Buying groups, scoring, and terms for Deal Desk and Legal.** Each buying group and what it wants, plus unusual commercial and contract terms (payment terms, free proof of concept, who pays for training, how long prices must hold), tagged with who should handle them.

<img src="screenshots/3-groups-dealdesk.jpg" alt="Buying groups and Deal Desk and Legal terms" width="360">

**4. Send to my team.** The AE picks who the note is for. Claude writes a note with only what that role needs, what the AE needs from them and by when. Code adds anything Claude left out, marked "added by check". One tap copies it for email or Slack.

<img src="screenshots/4-send-to-team.jpg" alt="Send to my team: note for Deal Desk" width="720">

**5. It gets better for each AE.** The AE's feedback on an earlier brief was turned into saved rules that shape every future brief. Rules can be switched off, deleted or added, and the Useful / Not needed / Always flag buttons on any brief line add more.

<img src="screenshots/5-ae-rules.jpg" alt="Saved rules for the AE" width="480">

**6. Five checks on every brief.** Each check takes its correct answer from the package itself. Where one fails, the page lists the exact line and links to it in the brief.

<img src="screenshots/6-checks.jpg" alt="Five checks, all passing" width="720">

## How it works: code vs AI

Code handles everything that must be exactly right. Claude handles judgment and writing. **Claude proposes, code checks.**

| Step | Done by | What happens |
|---|---|---|
| Read the package | Code | Unzips and reads the Word and Excel files in the browser |
| Label every part | Code | Word split by section number, Excel by tab and row; these labels are the sources every fact cites |
| Buyer rules | Code | Priority labels read from the buyer's Priority column; addenda override the main RFP; withdrawn requirements removed; "must" wording on lower-priority items and suspicious dates flagged |
| Write the brief | Claude | Decides what matters and what is unusual, describes buying groups and scoring, writes a short line and a full sentence for each fact, with a source ID and an exact quote |
| Check the brief | Code | Every source must exist and contain the quoted words; every date must appear in its source; wrong priority labels are corrected; anything that fails is marked "Verify" |
| One-page layout | Code | Deadlines and knock-outs first; every deadline, Mandatory requirement and the contact rule always stay on the page; days left counted from an "as of" date |
| Team notes | Claude, then code | Claude writes a note for the chosen role on request; code adds anything it missed (Mandatory items for the SE, deadlines for the Proposal Manager, commercial terms for Deal Desk, contract terms for Legal) |
| Feedback to rules | Claude | Turns AE feedback into general rules for future briefs |
| Checks | Code | Runs the five checks below |

## The five checks

The correct answers come from the package itself, found by code, so the checks work on any RFP.

1. **Sources always shown:** every fact has a source, and every source is real and contains the quoted words.
2. **Mandatory requirements on the page:** all of the buyer's Mandatory items are on the one page, labelled Mandatory, and nothing else is called Mandatory.
3. **Short enough for a phone:** the page is 250 words or fewer, and each line 12 words or fewer.
4. **Deadlines with time zone:** every dated deadline in the package is shown with its time zone, using the latest addendum dates.
5. **Who the AE may contact:** the contact rule is on the page.

"Run 3 times" writes three fresh briefs to test consistency. Where a check fails, the page lists the exact line and links to it in the brief.

**Bar for shipping:** 100% on sources, Mandatory items, deadlines and the contact rule; the phone-length limit met in at least 9 of 10 briefs; all of it on a test set of at least 20 real RFP packages, with 3 of 3 runs agreeing.

## Running it

The app is a single HTML page built to run as a Claude artifact on claude.ai. It uses the artifact runtime to call Claude (`claude.use("sample")`) and to save each AE's rules and last brief (`claude.use("db")`).

- **On claude.ai:** open the [published artifact](https://claude.ai/artifact/PBGeJ7KT5qg1GUW8s4Ei9T), or publish `index.html` with the two library files as your own artifact, and allow it to use Claude when asked.
- **Opened anywhere else** (for example from GitHub Pages): loading files, the code checks and the source viewer work, but writing a brief needs Claude, so the page says it cannot reach Claude.

Files:

- `index.html`: the whole app (file reading, rules, prompts, checking, brief view, profiles, team notes, checks)
- `jszip.min.js`: JSZip 3.10.1 (MIT), reads .zip and .docx files
- `xlsx.mini.min.js`: SheetJS Community Edition 0.18.5 (Apache 2.0), reads .xlsx files

The sample RFP package used during the exercise is not included. The "Use the sample package" button appears only when an `acme_sample.json` file sits beside the page.

## Known limits and next steps

- Five checks on one package is not enough to ship; next is a test set of 20+ past RFPs with known answers.
- "Send to my team" copies the note; sending it as an email draft through a connected mailbox would be the next step.
- Further ideas: suggested questions to send the buyer before the question deadline, and deadlines shown in the AE's own time zone.
