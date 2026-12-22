# Before anyone goes online

Draft, 2026-12-22. Each gate has an owner and a proof. Building can start before they pass. Real students can't join until every one does.

This is research, not legal advice. The marked items need someone qualified to confirm them.

## Gates

| # | Gate | Who | Proof |
|---|---|---|---|
| G1 | **Ask PUP.** PUP's [terms](https://www.pup.edu.ph/terms/) (2018) forbid getting material by means "not intentionally made available through the Services". No rule found names student apps. Write to PUP's data privacy office about the app and the mailbox check. | Owner | Their answer, or 30 days with none and a decision written down |
| G2 | **Register or not.** The Data Privacy Act's rules ask for registration at 1,000 people's sensitive data, or when processing is a risk or regular. Data about a person's education is sensitive by law. *Confirm with the National Privacy Commission.* | Owner | Registration, or the Commission's answer |
| G3 | **18 and over.** The Commission has said minors can't validly consent by themselves. Online stays 18+ until a guardian flow is reviewed. *Confirm.* | Owner decides, core builds | 070 C2 test |
| G4 | **Consent and privacy page.** `PRIVACY.md` and the website page change in the same release. | Head | [PRIVACY-draft.md](PRIVACY-draft.md), read by the owner |
| G5 | **Delete, export, block, report** work in the app and on the website. | Core, site | 070 C20 to C23 tests |
| G6 | **A breach plan.** Who is told, within 72 hours, and how. | Owner | One page, tried once |
| G7 | **The mailbox works.** Codes arrive at a real PUP mailbox, not in Junk. | Owner tries, core builds | Five codes in a row |
| G8 | **Accounts are the owner's.** Cloudflare Worker and D1, Resend, and the mail records for the domain. Two-factor on each. | Owner | Done in the dashboards |
| G9 | **A small group first.** 10 to 30 students for two weeks. | Release | The numbers below |

## Numbers to watch in the test group

Counted on the server from what it already holds. No analytics are added to the app.

- Students with a study day, by week.
- Share who come back in week two and week four. Studies see a drop around week four, so week one means little.
- Codes sent against codes entered.
- Runs held, reports, blocks.
- Rows written per student per day, against the estimate in ADR 0008.
- Who pauses or deletes, and at which step.

## Stop and turn it off

One report of real harm to a student, a leak of any size, or a request from PUP. The switch in the threat model does it with no app update, and the app goes on working offline.
