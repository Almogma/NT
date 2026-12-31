# Security audit

**Result: not passed.** One serious weakness in the research gate is closed. Two P1 points need the owner. No key, token, supplier letter, address or order was found in the repository, its history or the built site.

This repository is public, so weaknesses are named here without the steps to use them.

## Findings

| ID | Severity | What was wrong | Final |
|---|---|---|---|
| SEC-1 | P0 | A false record from a deceived research run could have been published and recommended | FIXED |
| SEC-2 | P1 | A private detail of the owner is in the public history | OPEN (owner) |
| SEC-3 | P1 | The analyst dropped an unknown product or a "not" in silence and answered another question | FIXED |
| SEC-4 | P1 | Protection of secrets and of the default branch depends on settings that are not switched on | OPEN (owner) |
| SEC-5 | P1 | Most data reached the site around the research gate | FIXED |
| SEC-6 | P2 | Text written by one research run became instructions for the next | FIXED |
| SEC-7 | P2 | The limits of the mail agent are written, not enforced | PARTIAL (owner) |
| SEC-8 | P2 | A damaged backup file made the site unusable | FIXED |
| SEC-9 | P3 | Smaller points on privacy and supply chain | ACCEPTED |

GATES-9 (P1, fixed) belongs here too: the rule against copied review evidence could be passed.

## What was tried

| Area | Result |
|---|---|
| Orders service: guessing, sessions, limits | In a copy only: no way in. Many wrong tries can lock the page for an hour; this is documented |
| Outside text in pages and messages: markup, links, mentions | Escaped everywhere it was tried |
| Links | `https` only |
| Private page | All 15 collections open to the owner alone |
| False records from a deceived research run | Passed the old gate, refused by the new one; the cases are tests |
| Text of one research run as orders for the next | Quoted and labelled as data now |
| Damaged backup in the browser | Refused before anything is written |
| Workflows | No secret in a pull request run. Actions pinned to major versions, not to commits |
| Dependencies | Locked and audited in CI |

No test was run against a shop, a supplier or the live services.

## What the owner has to do

1. The four settings under "What only the owner can do on GitHub" in [SECURITY.md](../SECURITY.md). The first goes together with a change of two workflows.
2. Decide on the private detail in the history (told in private).
3. Set the mail task to drafts only, or to approval for each message.

## Not verified

- What rights the token of a research session really has.
- The live orders service and the live private database.
- The owner's mailbox: not opened.
