# 074 Feedback

**Status:** building (the owner asked for it, 2026-12-23; it stays unlinked until its database is connected)

## What changes for the student

They can say what's wrong, what's missing or what they like, from a form on the website. Until now "Report a problem" opened GitHub, which needs an account most students don't have.

## Direction and references

- The owner, 2026-12-23: "a feedback form where we could get feedback based on users, we would need that".
- [ADR 0008](../adr/0008-online-backend.md): Cloudflare and D1. The website is already on Cloudflare Pages, so the form needs no other service.

## Keep

- The app sends nothing by itself. It only opens the page.
- GitHub issues stay, for people who use them.

## Behaviour

- **C1. One page,** `/feedback`, in the site's own look. No account, no name, no age.
- **C2. Three kinds:** something's wrong, an idea, I like this. The question above the box changes with the kind.
- **C3. What is kept:** the kind, the words (3 to 2,000 characters), a way to reply if they give one, and the app's version and device type when the app opened the page. The page shows all of it. No address, cookie or browser name is kept.
- **C4. The app opens it** as `/feedback?v=0.7.0&on=ios`, from "Report a problem".
- **C5. Nothing typed is lost.** If it doesn't send, the words stay in the box and the page says what to do.
- **C6. Junk is kept out.** Only this site's own page may send. A hidden field catches bots, bodies are at most 16 KB, control characters are taken out, and the form stops at 100 messages an hour.
- **C7. About a year.** A message over a year old is deleted when the next one arrives. The page and `PRIVACY.md` say so.
- **C8. Off until connected.** Until the owner connects the database, the page isn't linked, isn't listed for search engines, and says it couldn't send.

## Copy

- Title: "Send feedback". Kinds: "Something's wrong", "An idea", "I like this".
- Questions: "What happened?", "What would help?", "What do you like?"
- "Leave out your password and student number."
- Sent: "Got it. Salamat!"
- Empty: "Write a few words first."
- Offline: "You're offline. Your words are still here, so send again when you're back."
- Busy: "A lot of messages came in just now. Your words are still here. Try again in an hour."
- Failed: "It didn't send. Your words are still here. Try again, or report it on GitHub."

## Data shape

- `site/feedback.sql`: `feedback(id, at, kind, message, contact, version, platform)` in D1, bound to the Pages project as `FEEDBACK`.
- `site/static/_worker.js`: `POST /api/feedback`. `_routes.json` sends only that path to it, so every page is still a plain file.

## Errors

- 400 not a message, 403 another site, 413 too big, 415 not JSON, 429 the hourly stop, 503 not connected or the database failed.

## Motion and Reduce Motion

None of its own.

## Accessibility

Every field has a label and its hint is read with it. Errors are announced. After sending, focus moves to the thank-you. The kinds are real radio buttons.

## Out of scope

- A form inside the app. It comes with the redesign.
- Screenshots, ratings and surveys.
- Answering from the app.

## Turning it on

1. The owner creates the D1 database, runs `site/feedback.sql` on it and binds it to the Pages project as `FEEDBACK`.
2. One pull request links the page: the footer, the beta line, Help, the sitemap (and drops `noindex`), and the app's "Report a problem" (C4). It also corrects what the website says about data: "There is no IntPortal server" and "nothing is collected" on the home page, and "no server" in the privacy page's description, are then true of the app only.

## Test map

| Criterion | Check |
|---|---|
| C2, C5 | the built site in a browser at 390 and 1440, with the database missing, then connected |
| C3, C6, C7 | `feedback.test.ts`: the endpoint on a real SQLite |
| C8 | `check-build.mjs` |

## Open questions

None.
