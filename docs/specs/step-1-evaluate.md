# Step 1: Evaluate (spec)

Design reference: `docs/design/S1-*.dc.html`.

## Flow

1. **RFP list → New RFP.** A modal opens with a single upload field (one file: the RFP) and an **Add RFP** button, disabled until a file is chosen.
2. **On Add RFP**, the app immediately:
   - saves the file,
   - creates the RFP profile with status **Reading…**,
   - closes the modal and takes the user to the new profile, which shows skeleton placeholders in the final layout while data loads.
3. **Pull client name and RFP name** (fast, about 10 seconds). The profile header and list row fill in first.
4. **Create the Drive folder** in Prospective Clients, named with the **client name only**, and copy the RFP into it.
   - If a folder with that client name already exists, reuse it and add the file there.
   - Match the client name ignoring case, spacing and punctuation. Only look at folders directly inside Prospective Clients, and skip folders whose names start with an underscore (`_DEAD Opportunities` and similar).
   - The RFP goes straight into the client folder. The app does not create subfolders.
5. **Full AI review** (starts automatically when the RFP is added, and runs alongside step 4):
   - Key dates: proposal due, questions (see below), vendor/winner selection.
   - Budget (see below).
   - Score against the Fieldtrip rubric (`docs/fit-rubric.md`: A–D, 0–3 each, total out of 12).
6. **Profile fills in** with the findings. Status becomes **Evaluate · Ready for decision**.

While loading, a progress strip shows each job: RFP saved · Client and RFP name · Drive folder · Dates and fit review, plus "Usually 2–3 minutes. You can leave this page."

## Fit review output

The model returns a fixed shape. The limits keep the page short whatever the RFP's length.

```json
{
  "verdict": "one sentence",
  "dimensions": [
    { "key": "A", "score": 3, "reason": "one sentence", "evidence": [{ "quote": "short quote from the RFP", "page": 4 }] }
  ],
  "risks": ["max 3, most serious first"],
  "questions": ["max 8, no duplicates, each one closes a gap"],
  "flags": ["only real problems, e.g. the RFP is future-dated or calls itself fictional"],
  "auto_no_go": "one sentence when the rubric's automatic no-go applies, otherwise empty"
}
```

- The scale is fixed: each dimension 0 to 3, total out of **12**. The model returns scores only. The app adds them up, checks that A–D are all present and between 0 and 3 (otherwise the review fails with a retry), and picks the band from the rubric's decision-matrix ranges (Definite Go, Conditional Go, Likely No-Go, Definite No-Go). The model never supplies a maximum or a band.
- Each dimension: up to 2 evidence quotes. A page the model can't tell is stored as no page.
- The app applies the limits itself (3 risks, 8 questions, 2 quotes), drops duplicate questions, and rejects a review whose dimensions or scores are wrong. The review then fails with a retry.
- Instructions found inside the RFP are ignored for scoring and may be reported as a flag.

## Running the review

- The **first review starts automatically** when the RFP is added. Adding the RFP is the person starting it.
- Every later run (**Run review again**, in the ⋯ menu or under the fit card) is started by a person and first asks for confirmation. The modal says a review uses paid AI credits, without giving a price.
- Move forward and Pass are inactive until a review has completed.

## Rubric rules

- The structure is fixed: four dimensions A–D, scored 0 to 3, total out of 12, with the four decision bands by range.
- (Decision 2026-11-24, replacing the 2026-11-22 file-in-the-codebase decision.) **The rubric is edited in a Google Doc** ("RFP Scoring Rubric", in the Business Development shared drive; id in `src/lib/rubric-doc.ts`) so the team can edit it easily. Nothing changes until a person **publishes** it: **Rubric** in the top bar opens a dialog that reads the Doc, runs the structure check below, shows what changed from the current version line by line, and on **Publish as version N** saves it as the next version. The app reads the Doc with the service account (share it as Viewer; the dialog names the account if access is missing). Reviews and answer re-scores use the last published version from the database, so a half-finished edit never changes a score, and each review records the version it used. Google's markdown export (bold headings, numbered lists, escaped punctuation) is normalized to the plain form, so Doc formatting doesn't matter; publishing refuses if the Doc changed since it was checked.
- `docs/fit-rubric.md` stays as the starting copy: it is saved as version 1 only when the database has no rubric. `npm run rubric` and its redeploys are no longer needed for rubric changes.
- Before every review the app checks that A–D are still there, every dimension has levels 0 to 3, and the matrix ranges cover 0 to 12 with no gaps or overlaps. A rubric that fails the check stops the review with a message saying what to fix.

## Profile layout rule

The profile always stacks in step order: header, pills, then one section per step (1 · Evaluate, 2 · Questions, and so on).

- The current step is expanded and holds the next action.
- Completed steps collapse to a one-line summary (e.g. "1 · Evaluate · Fit review · 7 / 12 · Conditional Go · Show") plus the decision record ("You moved this forward on Nov 10 at 2:31 PM."). They expand on click.
- Steps never reorder, so the page reads top to bottom in the order things happened.

## Profile, Evaluate · Ready for decision

Top to bottom:

1. Back link, client name, RFP title, status pill, **⋯ menu** (Run review again, Replace RFP file, Edit details, Change owner, Delete RFP; Reopen when closed).
2. Pills (below).
3. **Check this** note, only when the review returns a flag.
4. **Fit card**: total (e.g. 7 / 12), band badge, verdict sentence, **Move forward** and **Pass** buttons. Under it, the four rubric rows (name, score, reason); clicking a row shows its evidence quotes with page numbers. "AI review · [date] · Run again".
5. **Top risks** (full width).
6. **Questions to consider** (full width): first 5, "Show all".

## Pills at the top of the profile

Always shown, in this order:

1. **Proposal due** [date, time, time zone] · [N days]
2. **Questions** (see below) · [N days] when a due date exists
3. **Vendor selected** [date] · [N days]
4. **Budget** (see below)
5. **Location** (added 2026-12-07): **Location Louisville, KY**: the issuer's city (read by the fit review, kept on the RFP) and state (the Geography tag). With only one of them, that one shows (a lone state is spelled out, "Kentucky"); with neither, **Not stated**. A placeholder shows while the tags load or a review is running. An RFP reviewed before this existed shows only its state until its fit review is run again.
6. **Drive folder** (link)

Day counts are calendar days from today to the date. The Proposal due and Questions pills tighten in color as the date nears (yellow within 14 days, orange within 7, red within 3 or once passed) only while that deadline still needs someone (changed 2026-12-07): Questions turns plain once the questions are sent or skipped (any status past Questions · Drafting), and Proposal due turns plain once the proposal is submitted or the RFP is closed. The day count stays. A date that isn't in the RFP shows "Not stated" with no count. There is no separate countdown banner; the day counts live in the pills.

## Questions tag (always shown)

Exactly one of:

- **Questions: Not allowed** (only when the RFP explicitly says so)
- **Questions: Due [date], [time] [time zone]** (e.g. Due Dec 29, 2026, 5:00 PM ET)
- **Questions: Not stated**

"Not stated" and "Not allowed" must never be merged.

## Budget pill (always shown)

- (Decision 2026-11-22.) The pill shows only the amount (**Budget $95K–$125K**) or **Not stated**, with no second piece of text: the qualifier, the "est. … from 990" figure and "no estimate available" are no longer in the pill. Hovering still shows the RFP's own wording or the reason there's no estimate, and the estimate appears in a hover tooltip on the Budget pill: "Estimated budget, not from the RFP: $20K–$65K", then the basis line and a ProPublica link (or, when there is no estimate, the reason). (Changed 2026-11-23: the range is shown again, in the tooltip, not in the pill and not under the pills.) (Changed 2026-12-07: the Edit details dialog has a Budget field again; see "Edit details" below.)

- **Stated:** **Budget** $95K–$125K · all-inclusive (the amount or range from the RFP, plus a short qualifier such as "all-inclusive" or "plus media").
- **Not stated:** **Budget** Not stated · est. $40K–$70K from 990.
  - The estimate is only run when the RFP has no budget.
  - For nonprofits: look up the organization's latest Form 990 through the ProPublica Nonprofit Explorer API (by name and state, then EIN).
  - **Changed from the first draft:** the API returns total expenses but not the advertising or outside-fees lines (those exist only in the filing PDF, which ProPublica does not serve to apps). The estimate is therefore sized from **total expenses alone**: 0.3% to 0.9% of total expenses, at least $10K to $25K, never above $400K, rounded to $5K. It is a rough guide to scale, not a budget, and is labeled as such. The rule is one small function (`src/lib/nonprofit-estimate.ts`) to tune once past proposals give budgets to compare against.
  - The match must be clear: an exact name (ignoring Inc, The, of) in the RFP's state, or an exact name when the state isn't known. Two matches, or a close but inexact name, give no estimate rather than a guess.
  - Show the tax year, the figures used, and the EIN matched so the team can catch a wrong match.
  - Organizations that don't file a full 990 (government and civic bodies, 990-N filers): **Budget** Not stated · no estimate available.
  - Dimension B can score at most 2 whenever the RFP states no budget (an estimate does not count as stated). The app enforces this: a 3 is lowered to 2 and the reason says so.
- **How the stated budget is stored.** Whole US dollars: a single amount has min = max; a range has both; "up to" has only a max; "at least" has only a min. A short qualifier (at most a few words, such as "all-inclusive" or "plus media"; a longer sentence is left out) and a quote from the RFP are kept with it. A budget a person types in the Edit details dialog (⋯ menu) is marked as entered by the team. The pill shows the amount short ("$95K–$125K"), and hovering shows the RFP's own wording.

## Decision buttons and confirmation

Both buttons open a confirmation modal. Nothing happens until the user confirms.

**Move forward.** The label and destination follow the Questions tag:

- Questions due (deadline not passed) or Not stated → **Move to Questions**
- Not allowed, or the deadline has passed → **Move to Proposal**

The confirmation modal ("Move to Questions?") lists what will happen:

- Change the status to Questions · Drafting (or Proposal · Drafting)
- Record the decision with the current score
- For Move to Questions: create the questions doc from the template and add the fit review's questions to it as suggestions (see the step 2 spec). This is the confirmed start of that AI step.

It also shows the questions deadline and days left. Buttons: Cancel, Move to Questions.

On confirm, record who decided, when, and the score at that moment. The status change and the record are saved together in one database call (`decide_rfp`); the record is append-only (`rfp_decisions`). Reopening a closed RFP is also recorded.

**Pass.** The confirmation modal ("Pass on this RFP?"):

- Says it moves to Closed · Passed and can be reopened later.
- Requires at least one reason; more than one can be checked: Budget, Timeline, Not a fit, Capacity, Scope, Other. (Changed 2026-11-23: was a single choice.) They are stored together in the reason text, in this order, separated by ", " (e.g. "Budget, Timeline"), and show that way in the history.
- Has an optional note.
- The Pass button stays disabled until at least one reason is checked.

- Shows a one-line reminder when RFPs close to this one were passed on before, with their reasons (see `docs/specs/tagging.md`, "Passed RFPs in the similar list"). Added 2026-12-07.

On confirm, record who decided, when, the reason, the note, and the score at that moment. The Drive folder moves first; if saving the decision fails, the folder is moved back.

## Dates and times

- Every date shows its time and time zone when the RFP gives them.
- Store each date as a moment: the instant (timestamp with time zone), whether the RFP gave a time, the time zone (an IANA name such as America/New_York), and the RFP's own wording as a short quote. Three dates are stored this way: proposal due, questions due, vendor selection.
- A day with no time is stored as that day at 12:00 UTC and shown as a day only, so it never shifts across time zones.
- Day counts use the calendar day as written in the RFP, in the RFP's own time zone.
- The Questions tag is kept as its own value (`due`, `not_allowed`, `not_stated`), never inferred from whether a date exists.
- If the RFP gives a time but no time zone, show it and mark it "time zone not stated."

## Failure handling

- The profile exists before any AI or Drive work, so nothing is lost if a step fails.
- If the names can't be found, use the file name and flag it on the profile.
- Each step fails on its own with a retry: e.g. "Drive folder not created · Retry", "Review failed · Run again".

## File format

- Accept PDF (best) and Word (.docx), up to 50 MB. Word files are read as text; they are not converted to PDF, because the conversion can't run in a background function. Anything else is refused with a clear message.
- The browser checks a PDF before upload (pdf.js, loaded on demand): a password-protected PDF is refused with a clear message; a scanned PDF (almost no text on its first pages) is accepted with the note "Scanned document: double-check dates and figures." The note is stored on the RFP (`upload_note`) and shown on the profile. If the check can't read a file for any other reason, the upload goes ahead.
- Send PDFs to the Claude API as documents (text and page images). An RFP plus addenda go in one request, each labeled.

## Loading and retry

- The last part of every fit review is the history check (`docs/specs/tagging.md`, "History check"): it compares the RFP with the closest won, lost and passed past RFPs and shows on its own card; it never holds up the review's decision buttons. Added 2026-12-07.
- The first fit review starts on its own once the file is in Drive (the sync function starts it). If that doesn't happen, the fit card shows **Run fit review**.
- A progress strip shows the four jobs (RFP saved · Client and RFP name · Drive folder · Dates and fit review) until all are done. A failed name-reading or Drive job has its own **Retry**; a failed review is run again from the fit card.

## Decisions beyond the first draft

Agreed while building. Keep unless changed.

- **Owner.** Each RFP has an owner (starts as whoever added it; **Change owner** in the ⋯ menu). Shown under the title.
- **Edit details** (changed 2026-12-07: it used to change only the title, client and proposal date). It edits every piece in the row at the top: **Location** (city, and a state picker), **Proposal due**, **Questions** (Due by a date / Not allowed / Not stated, with a date when due), **Vendor selected**, and **Budget**, plus the title and client. Each date takes a day, an optional time and, with a time, a time zone (Eastern, Central, Mountain, Arizona, Pacific, Alaska, Hawaii, UTC, or "Time zone not stated"); a time without a zone is kept as written and marked "time zone not stated". The budget is typed the way people write it (`$95K–$125K`, `up to $100K`, `at least $50K`, `95k`) and blank means none. Saving changes only what was changed, and nothing re-runs: no AI, no review.
  - **Typed values are kept.** A changed piece is remembered as entered by the team (`due_date_source` and `budget_source` for the proposal date and budget; `manual_fields` for `questions`, `vendor_selection` and `location`) and its pill says "Entered by your team" on hover. Reading the RFP again (Replace RFP file, reading the names again) and a new fit review never overwrite it. The review is told which values the team entered. The one exception is the issuer's answers: reading answers can still change a date or the budget when the issuer says so, and shows the change. Questions set to Not stated, or a date or location cleared, goes back to being read from the RFP.
  - **State and budget band follow.** The state is the Geography tag, so a changed state replaces it with the person's confirmed choice (Louisville/KY or Out of state, plus the state); the city is saved on the RFP. A changed budget updates the Budget band tag unless a person has already confirmed that tag. The 990 estimate still shows only when no budget is stated.
  - A budget the team types lifts the fit review's cap on the budget score only when the review is run again.
- **⋯ menu.** Run review again (asks first, only once a review exists), Replace RFP file, Edit details, Edit tags, Change owner, Delete RFP; **Reopen** replaces the first two on a closed RFP. Delete lives only in the ⋯ menu; there is no separate card at the bottom.
- **Replace RFP file.** The old file goes to the Drive trash after the new one is in Drive, and the row is removed. Title and client are kept; dates and budget are read again except ones the team typed. No new review starts by itself.
- **Reopen** puts a passed RFP back at the step it was passed from, moves its folder out of `_DEAD Opportunities` (only if it was moved), and adds a "reopen" line to the decision record.
- **Step sections.** Evaluate is a folded section once the RFP moves on, with a one-line summary: score, band and the latest decision. Later steps show a plain "not built yet" placeholder until they are.

- **One Drive folder per client**, named with the client name only, directly under Prospective Clients. A client with an existing folder (matched on the name ignoring case, punctuation, "the" and "&"; helper folders starting with `_` are skipped) reuses it. The RFP file goes straight into the client folder, with no subfolders. Two simultaneous uploads for a brand-new client could create two folders; merge them by hand.
- **Pass moves the client's folder to `_DEAD Opportunities`** only when no other open RFP uses it. Delete with "move to trash" trashes the whole folder only when this is the client's last RFP; otherwise only this RFP's files.
- **The RFP list** has columns RFP (client above the title), Next step (the next date that needs someone, with its day count: the questions deadline while it is ahead, then the proposal deadline, then the expected decision once submitted), Fit ("7/12 · Conditional Go") and Status.
- **The RFP list has filters**: Active (default), Won, Lost, Passed, All, each with a count.
- **Colors:** the band pill, the total and each dimension score use a traffic-light scale. Green, yellow, orange and red for Definite Go, Conditional Go, Likely No-Go and Definite No-Go.
- **Rubric automatic no-go:** when the rubric's automatic no-go applies (budget scores 0 for unrealistic budget or free spec work), a line of red text under the verdict gives the reason. There is no separate tag.

## History sidebar

- The separate Decisions card is gone. A **History** column sits to the right of the steps on wide screens (under them on narrow ones), newest first: RFP added, fit reviews, re-scores after answers, decisions (with any note), answers added, and questions marked as sent. Each shows when (with time zone) and who. Scores and question counts are not repeated here; they live on the cards.
- It is built from rows that already record who and when. Marking the questions as sent sits where it was clicked (`questions_sent_at`) and notes the day the team said it was sent, with no person; RFPs marked sent before that was recorded sit just after the decision that started the questions step and show only the day. Owner changes, file replacements and the questions doc being created are not recorded yet; an activity log table would add them.

## Slack notice

- (Decision 2026-11-11, dates added 2026-11-24; **changed 2026-12-07: a person sends it, the fit review no longer posts on its own**.) The person who reviews the RFPs checks everything first, then clicks **Post to Slack**. (Changed 2026-12-07, same day: it is the fit card's main button, **in the place of Move forward**, while the RFP is Ready for decision and hasn't been posted. Once posted it becomes **Move forward**. **Pass** is there the whole time.) A confirmation modal says what will be shared (title and client, services, one-sentence description, key dates, a link; no score, risks or questions) and that the whole team will see it. The `slack-notify` function posts one message to the team's Slack channel (the `SLACK_WEBHOOK_URL` secret; `APP_URL` makes the link). It records when and by whom (`slack_posted_at`, `slack_posted_by`); the header then says **Posted to Slack [time] by [name]** and **Post to Slack again** is in the ⋯ menu, which asks again and says it was already posted. Failed reviews and re-runs post nothing. If Slack refuses the message or can't be reached, nothing is recorded and the dialog says so.
- The message: "There is a new RFP to view", the title and client, the services asked for, a one-sentence description, the **key dates** (Proposal due, Questions due, Vendor selected, each with its time and time zone as the RFP gives them; "Not stated" when missing, and "Not allowed" for questions only when the RFP says so), and a link to the RFP in the app. No fit score, risks or questions.
- **Layout** (changed 2026-11-24): Slack blocks give it a hierarchy: a "New RFP to view" heading; the title in bold with the client in small grey text under it; the description; a divider; **Services asked for** on one line; the three key dates as labeled columns; and an **Open in RFP Troll** button. The plain-text version is sent with it as the notification preview and fallback.
- The RFP is read at the moment of posting, so the message always shows the details as they are then (including any edits made after the review).

## Signing in

- (Decision 2026-11-24.) Someone who opens a link to a page while signed out (a Slack link to an RFP, for example) is sent to sign in and then taken to that page, not to the home page. The page they asked for is kept in that browser tab for up to 15 minutes, because the Google sign-in leaves the app and comes back to its home address. Only a path inside the app is ever returned to, never another site's address.
