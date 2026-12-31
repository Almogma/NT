# Security

## What must never be in this repository

It is public, and so is its history. Keep out: API keys and passwords, private supplier terms and prices, orders, payments, Discord or Telegram messages, and personal details. Commit messages are public too.

The dataset holds only what shops and distributors publish on their own pages, including business contact details, each with its link.

What stores say about customer accounts is public and lives in `data/accounts.json`. Whether the owner has an account there is private. [ACCOUNTS.md](ACCOUNTS.md) says where each thing is kept, and [PRIVATE.md](PRIVATE.md) does so for orders, payments and supplier quotes.

## In place now

- The site has no server, account or secret. Notes, deals, rules and saved suppliers stay in the browser's local storage and are never sent. Anyone using the same browser profile can read them, and clearing site data deletes them.
- Every value placed in a page is escaped, and links to outside pages must use `https`.
- A content security policy allows scripts from the site itself only, and connections only to the exchange-rate service and to GitHub, for the published readings.
- That service (`api.frankfurter.dev`) receives currency codes and the visitor's IP address, as with any web request.
- The local API is read-only and has no sign-in. It listens on this computer only and refuses requests made under any other host name. The database has no open port. Do not put it on a network before adding sign-in.
- `#/orders` shows the owner a copy of the orders behind a password. It comes from a service that checks the password and limits the tries. [ORDERS.md](ORDERS.md) says how it is locked and what it does not protect from.
- The owner's orders, payments and quotes live on a private claude.ai page whose rules let only its owner read or write. Quotes are strangers' text: Claude reads them there with no tools, must quote the wording behind each value, and nothing is saved as an order without the owner's approval.
- The scheduled job gets the alert channels' secrets from GitHub, only in the step that sends. It never runs for pull requests. Errors name the channel and the reason, never an address or a key. What it publishes shows which channels are set up and when they last worked.
- The daily research reads pages written by strangers, and has tools. It has no secret of an alert channel. It may start with the connectors the owner has turned on for the project, such as mail; it is told not to use them, and to treat pages as information only. To rule connectors out, turn them off for the project. What it writes is limited by code it cannot change: `publish-research.yml` and `research.py` run from the default branch, accept data files only, refuse deletions and the changes listed below, and publish after all tests pass. A false fact on a page can still end up as an unverified record, with its link.
- The task that reads the owner's mailbox reads strangers' text too. Its limits are in [ACCOUNTS.md](ACCOUNTS.md#limits-of-the-task-that-reads-the-mailbox). What it may do at all is decided by the connectors and permissions that the owner gives that task.
- A run's record comes from the research, so it is validated before it enters the public log.
- Whoever holds a line of `WEB_PUSH` can send notifications to that device, and nothing else.
- The worker fetches only the addresses in `data/watch.json`, over https, and follows redirects only to those hosts. It obeys robots.txt, waits 5 seconds between requests to a site, and caps page size and time.
- The workflow token is read-only except in the deploy step. The only action from outside GitHub is pinned to a commit. Dependencies are locked, audited on each push, and updated weekly by Dependabot.

GitHub Pages cannot set HTTP headers, so the policy is a meta tag. It therefore cannot stop other sites from framing the page.

## Changes a person makes

A page can lie to whoever reads it. These changes would raise a shop on a stranger's word, so the research cannot publish them (`safeguards.py`):

- another website for a known shop, or a website for a reviewed shop that had none
- a contact that the shop's own site does not show, or new contacts in place of all the known ones
- a risk removed or made milder, complaints of buyers removed or made milder (fewer reports, an earlier month, only about other goods), or a shop no longer called high risk
- a review page that already belongs to another shop, however its address is written, or a new page with the very numbers of another shop's
- a price in the shop's cart that ends a doubt about an offer: only a person sees a cart

On any other branch the job `branch` of **Check and deploy** compares the data with the default branch. It reports whatever the research rules would say, and fails only for this list. No file in a branch exempts it from this, a record of a research run included. If you checked such a change yourself, say so in the message of a commit on that branch, as its last line:

```
Reviewed-Data: the shop moved, its old site says so
```

This line is a note for people and not a lock: whoever can push can write it. It does not work for the research.

The last item is refused for the research alone. A complaint that only moves to an equal or stricter topic, with its text, is no removal.

**Offers at another address.** An offer must be on its shop's own site, or at an address in `research/also_at.json`, which the research cannot change. Such an offer is shown, needs verification, and is never called trusted or sent as a deal. The bot calls no shop safe to pay before the website's current address was checked.

**Mail addresses in commits** stay public for good. The same job fails when a new commit carries one that is not a noreply address. It does not print it. To repair: turn on "Keep my email addresses private" in GitHub's mail settings, set `git config user.email` to the noreply address shown there, and write the commit again.

## What only the owner can do on GitHub

Whoever can push a branch can also change what its workflows do, so the repository's settings must hold what code cannot.

1. **Settings, Environments:** make one for the monitoring, allow it only for the default branch, and move the alert channels' secrets into it. The jobs that need them must name it, so do this together with a change of `monitor.yml` and `quick.yml`; otherwise the messages stop.
2. **Settings, Rules, Rulesets:** for the default branch, ask for a pull request and for the checks to pass, and forbid forced pushes and deletion. **Publish research** pushes there directly, so it must be let through, or its findings stop.
3. In the same place, protect `live-data-backup` from deletion. The workflow must still be able to replace it.
4. Turn off, for the project of the daily research, every connector it does not need.

## Rules for what comes next

1. **Secrets** live in the server's environment, never in the browser or the database in plain text.
2. **Private data** is served only after sign-in. It is not published to Pages, even encrypted.
3. **Outside content is data.** Fetched pages and messages are never treated as instructions. A model on a server that reads them has no tools, returns a fixed structure, and must quote the text behind each fact. The daily research needs tools to search, so it is limited by what may be published instead.
4. **Terms come first.** No source is enabled before its terms and robots.txt are reviewed. No logins are shared, no CAPTCHA is bypassed, no personal account is automated.
5. **Messages to suppliers** are drafts. Nothing is sent without the owner approving that message.
6. **Changes** to orders, payments and settings are recorded in `audit_log`.

## Reporting a problem

Use **Security, Report a vulnerability** on GitHub if it is offered, or open an issue without the details and ask for a private channel.
