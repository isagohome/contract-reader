# Benchmark: how well Contract Reader understands contracts

Run it with `sh tests/benchmark.sh` (about a minute, nothing to install, nothing sent anywhere).
`sh tests/benchmark.sh dev 4` scores every 4th practice contract instead, for finding faults.

## Scores over time

| Date | Total | What changed |
| --- | --- | --- |
| 24 December 2026 | 56 | first score |
| 24 December 2026 | 61 | three new checks: words defined twice, words never defined, rules that contradict each other. Catching mistakes went from 31% to 54%, nothing else moved |
| 24 December 2026 | 61 | missing-definition check reworked: lost definitions caught went from 11% to 24% (9 of 37), catching mistakes from 54% to 56%, nothing else moved |

In that second run, a word defined in two ways was caught 76% of the time, the same rule with another number 54%, and a lost definition 11%. Each of these three rests on only 37 planted mistakes. The last one is low on purpose: the check stays silent when the word may be explained elsewhere, because a false alarm costs trust. The mistakes planted here use fixed wordings, so real contradictions in other words will be missed more often.

## The first score in detail: 56 of 100

The total is the plain average of five areas. It is our own measure: compare it only with later runs of this same benchmark.

| Area | Score | What is measured | Data |
| --- | --- | --- | --- |
| Finding clauses | 41% | F1: finds 71% of the clauses lawyers marked, and 29% of its notes on those subjects sit on a marked sentence | CUAD, 102 contracts, 1,466 marks |
| Sorting by subject | 78% | the right subject from the text alone, without the title | LEDGAR, 9,552 clauses |
| Logic | 76% | does the agreement say this, say the opposite, or not mention it | ContractNLI, 123 agreements, 2,091 statements |
| Catching mistakes | 31% | mistakes we planted | our own, in the manner of ContractScrub, 277 mistakes |
| Noticing changes | 56% | small edits that change the meaning | our own, in the manner of CLAUSE, 1,292 edits |

## How to read it

- All contracts are from the parts kept aside. The benchmark prints counts, never contract text, so they stay unread.
- **ContractScrub, CLAUSE and LegalBench themselves were not run.** They are not on this computer. Areas 4 and 5 are stand-ins with our own edits, so they cannot be compared with published scores. LegalBench is not covered at all.
- Areas 1 to 3 use the published test data but our own way of counting, because the program writes notes instead of the answers those tests expect. Do not compare them with published scores either.
- Finding clauses: 29% is a low estimate of how often a note is right. The lawyers marked only certain sentences, and a note on another sentence can still be true.
- Sorting: some subjects have more than one accepted answer (`OK` in `tests/ledgar-measure.js`), and 343 clauses with a vague label are left out.
- Logic: always giving the most common answer to each statement scores 67%, so the program adds 9 points. It has no way to say "the opposite", so all 220 of those count as wrong.
- Mistakes and changes: each kind counts equally. They use the shorter contracts (under 45,000 characters) and every second ContractNLI agreement. A change counts as noticed when the warnings, the duty list or the key numbers of that sentence change. Rewording without a change of meaning set it off in 3% of cases.

## Full result of the first score

```
OVERALL 56 of 100   (contracts kept aside; the average of the five areas)

1 Finding clauses      41%   F1 on 1466 marks in 102 contracts (CUAD): finds 71% of them; 29% of its notes are on a marked sentence
2 Sorting by subject   78%   of 9552 clauses (LEDGAR), text only; 343 with a vague label left out
3 Logic                76%   of 2091 statements about 123 agreements (ContractNLI); always giving the most common answer: 67%
4 Catching mistakes    31%   of 277 mistakes planted by us (like ContractScrub)
5 Noticing changes     56%   of 1292 changes of meaning made by us (like CLAUSE)

Basics, not in the total: kind of contract 89% of 85, both sides named 76% of 101, which law applies 77% of 83, contract date 88% of 81

--- 1 Finding clauses ---
is the kind of clause in the contract at all? finds 89%, right 57%, F1 70%; marked sentences with any note: 84%
kind | marks | found | notes | notes on a mark | F1
Anti-Assignment | 137 | 82% | 310 | 37% | 51%
Cap On Liability | 118 | 83% | 285 | 34% | 48%
Insurance | 117 | 97% | 253 | 49% | 65%
Audit Rights | 105 | 79% | 220 | 38% | 51%
Minimum Commitment | 88 | 51% | 99 | 44% | 48%
Revenue/Profit Sharing | 87 | 69% | 311 | 22% | 33%
Post-Termination Services | 82 | 78% | 559 | 11% | 20%
Exclusivity | 78 | 73% | 281 | 20% | 31%
Rofr/Rofo/Rofn | 68 | 46% | 95 | 35% | 39%
Change Of Control | 62 | 61% | 127 | 29% | 39%
Ip Ownership Assignment | 61 | 62% | 206 | 19% | 30%
Non-Compete | 59 | 76% | 109 | 40% | 53%
Covenant Not To Sue | 44 | 75% | 111 | 29% | 42%
Non-Transferable License | 43 | 60% | 54 | 48% | 54%
Termination For Convenience | 41 | 68% | 111 | 25% | 37%
Volume Restriction | 35 | 37% | 45 | 31% | 34%
Renewal Term | 31 | 90% | 100 | 29% | 44%
Competitive Restriction Exception | 27 | 41% | 79 | 13% | 19%
Liquidated Damages | 23 | 70% | 34 | 47% | 56%
Irrevocable Or Perpetual License | 23 | 87% | 21 | 86% | 86%
Warranty Duration | 19 | 42% | 42 | 19% | 26%
No-Solicit Of Employees | 18 | 89% | 30 | 53% | 67%
Notice Period To Terminate Renewal | 18 | 83% | 39 | 41% | 55%
Uncapped Liability | 16 | 69% | 41 | 27% | 39%
No-Solicit Of Customers | 15 | 47% | 27 | 30% | 36%
Joint Ip Ownership | 14 | 57% | 18 | 44% | 50%
Non-Disparagement | 12 | 83% | 39 | 26% | 39%
Third Party Beneficiary | 11 | 73% | 16 | 50% | 59%
Unlimited/All-You-Can-Eat-License | 6 | 0% | 0 | 0% | 0%
Source Code Escrow | 5 | 60% | 6 | 67% | 63%
Most Favored Nation | 3 | 67% | 9 | 22% | 33%
Price Restrictions | 0 | 0% | 56 | 0% | 0%

--- 2 Sorting --- no subject given 8%, wrong subject 14%; each of 95 subjects counted equally 73%

--- 3 Logic --- says so: 86% of 968 right; not mentioned: 84% of 903 right; the opposite: 0% of 220 (it has no such answer; for 35% it gave the note anyway); shows the right sentence 94%

--- 4 Mistakes --- 70 CUAD and 62 ContractNLI contracts; 11% already had such a note before we planted anything
a defined word loses its definition | 37 | 0% +-0
number in words and in digits differ | 71 | 100% +-0
one word defined in two ways | 37 | 0% +-0
points to a section that is not there | 54 | 69% +-12
points to the wrong section | 41 | 15% +-11
same rule twice with another number | 37 | 0% +-0

--- 5 Changes --- kind | how many | its warnings change | warnings, duties or key numbers change
a ban becomes a duty or a right | 177 | 47% | 59% +-7
a duty or a right becomes a ban | 359 | 28% | 46% +-5
a time limit changes | 68 | 24% | 99% +-3
an exception is added | 413 | 30% | 30% +-4
the sides trade places | 275 | 18% | 45% +-6
CONTROL same meaning, other word | 302 | 2% | 3% +-2
```
