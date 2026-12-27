# Drafting contracts without AI: what is needed

Status: a first version was built on December 26, 2026 (`src/clauses.js`, `src/writer.js`, `src/writing.js`). At the owner's request it starts from a sentence in your own words instead of a list of questions, and covers 14 kinds of contract at once.

**Built:** understanding a request, choosing and filling clauses, numbering, asking for what is missing, a balance in favor of either side, a check by the reader from both sides, changes by asking, Undo, printing and a Word file.

**Still open, most important first:**

- [ ] **A lawyer reads `src/clauses.js`.** Until then the drafts are starting points, and the program says so.
- [ ] State rules for home leases, loans and jobs (deposits, notice, interest limits, wages). Today the draft only says that such rules win and must be checked.
- [ ] Saving the answers, to continue later
- [ ] Notes on when a notary or witnesses are needed

The rest of this file is the original plan. Its check marks were not updated.

## Rules that do not change

- No AI of any kind: not online, not on the computer, not as an option.
- Everything stays on the device. No network use.
- Plain words, for people who have not studied law.
- The program never makes up legal wording. Every sentence comes from a template that a person wrote and checked.

## How it would work

1. You pick a type of contract.
2. You answer plain questions ("Who is paying?", "How many days' notice?").
3. Fixed rules choose the matching clauses and fill in your answers.
4. Contract Reader reads the draft and points out blanks, missing parts and one-sided terms.
5. You save it as a Word file or print it.

The same answers always give the same contract.

## What is already there

- [x] Offline page that blocks network use
- [x] Spotting blanks, open choices and wrong section numbers
- [x] Lists of protections usually expected, for some contract types
- [x] Warnings for either side, and plain-English wording next to the original
- [x] Reading Word files, and printing (or saving as PDF)

## What is needed

### 1. Templates (the most important part)
- [ ] Contract wording written by lawyers, with a license that allows changing and sharing it
- [ ] A record for each one: where it came from, its license, its version and the date it was checked
- [ ] Credit shown in the program where the license asks for it
- [ ] Places to look first: Common Paper (listed as CC BY 4.0) and Bonterms (listed as CC0 1.0). Confirm each license on the template itself.
- [ ] For factory-to-distributor contracts: the ITC Model Contract for the International Distribution of Goods shows which clauses to cover. Check its reuse terms before copying any wording.
- [ ] For medical products, also cover: recalls and who pays, complaints and injury reports, who holds the approval, tracing by lot number, quality rules, advertising limits, insurance, health-care payment laws
- [ ] Sources for everyday contracts such as leases and freelance work, which are harder to find

### 2. A clause library
- [ ] Each template split into clauses, marked "always needed" or "optional"
- [ ] Two or three versions of important clauses: favors you, balanced, favors them
- [ ] A plain-English explanation for each clause
- [ ] Notes on which clauses need each other and which cannot be used together

### 3. Questions
- [ ] Start from the questions in your clause list: who are the parties, what is sold or done, how much and when, start and end, what could go wrong and who pays, which side you are on, which state's law, and any promises made outside the document
- [ ] A short list of plain questions per contract, each with a line on why it matters
- [ ] Follow-up questions that appear only when needed
- [ ] Checks on answers: real dates, amounts, nothing left empty, an end date after the start date

### 4. The part that builds the contract
- [ ] Order of the parts: parties, definitions, scope, price and payment, length and renewal, delivery and acceptance, warranties, secrecy and ownership, protection and insurance, limit on what is owed, ending and time to fix problems, disputes, general terms, signatures, exhibits
- [ ] Filling in names, dates and amounts the same way everywhere
- [ ] Choosing clauses from the answers
- [ ] Numbering sections and keeping "see Section 4" correct
- [ ] Grammar for one or several people, and for people or companies
- [ ] Only including definitions that are used
- [ ] Signature lines for everyone involved

### Writing rules for every template (from your clause list)
- [ ] "Must" for duties and "may" for choices. One duty per sentence, and always say who does it.
- [ ] A number or a date instead of a vague word
- [ ] Say what happens when a duty is missed
- [ ] Use a defined word the same way everywhere
- [ ] Unknown facts stay a visible [BLANK]. Never invent one.
- [ ] The six sample clauses in your list (ending by either side, time to fix a problem, a limit for both, responsibility by fault, renewal only by agreement, a warranty with repair or refund) are starting points. A lawyer has to check them first.

### 5. State rules
- [x] First Florida notes in the reader, checked on the Florida Legislature's website in December 2026 (`STATE_LAW` in `src/rules.js`)
- [ ] A choice of state, starting with only one
- [ ] For each contract type: what that state requires, forbids or limits (for example deposits and notice periods in leases)
- [ ] The official source and date for each rule, and a warning when it has not been checked recently
- [ ] A clear "I do not cover this state" instead of a guess

### 6. Safety checks before saving
- [ ] Run every draft through Contract Reader, from both sides
- [ ] Block "finished" while there are blanks or open choices, and mark it DRAFT
- [ ] Say clearly when to see a lawyer (large amounts, homes, businesses, children, health care)
- [ ] Say when a notary or witnesses may be needed

### 7. Saving
- [ ] Writing a Word file (the program can only read them today)
- [ ] A choice to save your answers in a file, so you can continue later. Nothing is kept unless you ask.

### 8. Tests
- [ ] Every combination of answers gives a complete contract, or a tested sample of them when there are too many
- [ ] No blanks, broken section numbers or clauses that contradict each other
- [ ] Contract Reader finds every expected protection in the draft
- [ ] A lawyer reads each template and several finished drafts before anyone relies on them

## Material you already have (added December 2026)

`drafting-blocks.json` holds the 16 starter clauses from your clause pack, with blanks such as `{{days}}` to fill in. No lawyer has checked them, and the program does not use them yet.

Rules from the pack to follow when the tool is built:
- [ ] Ask first: type of contract, which side you are on, price, dates, state and your biggest worry
- [ ] Start from a clause a lawyer has approved and fill the blanks. Never write a clause from nothing.
- [ ] "Shall" or "must" for duties, "may" for choices, one name for each thing
- [ ] Run Contract Reader on the draft before showing it
- [ ] Check that every section number, defined word and exhibit exists
- [ ] Show blanks clearly, and do not call a draft final while any are left

## Order of work

1. **Confidentiality agreement (NDA).** Short and common, and Contract Reader has been tested most on these.
2. **Freelance or services agreement**
3. **Simple sale of goods or equipment**
4. **Loan between two people** (needs state limits on interest)
5. **Home lease**, one state at a time (needs the most state rules)

Finish and check one before starting the next.

## Not planned

"Any legal document" is not realistic without AI, and would not be safe with it either. Each type needs its own checked template.

Leave these to a lawyer or official forms: wills and trusts, divorce and custody, court papers, immigration papers, property deeds, powers of attorney.

## What only you can provide

- [ ] Which contract you need first, and for which state
- [ ] A lawyer or legal aid clinic to check the templates
- [ ] Contracts you like, with names removed, as examples of layout and style
