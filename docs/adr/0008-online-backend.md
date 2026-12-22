# 0008 The online layer runs on Cloudflare Workers, D1 and Durable Objects

**Status:** proposed, 2026-12-22

## Context

One developer, close to no budget, phones on weak data in the Philippines, and a website already on Cloudflare Pages. The layer needs small signed writes, a ranked read, and live rooms for races.

## Decision

One Worker at `api.intportal.app`, in `server/` in this repo ([ADR 0006](0006-one-repo.md)), written in TypeScript.

- **D1** holds accounts, events, daily totals, friendships, circles and leagues.
- **One Durable Object per race** holds the questions, the answers and the clock. It sleeps between messages.
- **Resend** sends the rare mailbox code (070 C11).
- **Accounts are a key on the phone.** An Ed25519 key pair is made on the phone and kept in the Keychain or Keystore. Every request is signed. There is no password.
- **The XP rule is written twice and tested once.** Rust (the phone) and TypeScript (the server) run the same case file, `server/xp-cases.json`.
- **A payment company's hosted page** sells supporter items (069 E) and tells the Worker when one is paid for. The Worker checks the message's signature before it makes a key.
- No KV, R2, Queues or analytics.

## Cost

Estimate, per student per day: 12 requests, 30 rows written, 500 rows read. Prices read on 2026-12-22. Indexes write rows too and aren't counted here, so plan on half the free limit until the closed test gives a real number. The free database holds 500 MB; events fold into daily totals after eight days to stay far under it.

| Students a day | Requests | Rows written | Cost a month |
|---|---|---|---|
| 100 | 1,200 | 3,000 | $0 |
| 1,000 | 12,000 | 30,000 | $0 |
| 3,333 | 40,000 | 100,000 (the free limit) | $0 |
| 10,000 | 120,000 | 300,000 | $5 |

Mail is only for ties, so Resend's free plan (100 a day, 3,000 a month) is enough. The server stops at 90 a day.

## What was turned down

- **Supabase:** a free project pauses after a week without use, which a semester break would do. About $25 a month at 10,000 students.
- **Convex:** about $12 to $16 a month at 10,000 for calls alone.
- **Firebase:** about $24 a month at 10,000, and a leaderboard bills every row it shows.
- **A server in Rust.** It would share the XP code, but it is more to learn and debug than ten lines tested against one file.

## Consequences

- The app talks to one more fixed host, from Rust, behind the `net` feature. The webview's content policy stays closed.
- D1 can be rolled back 7 days on the free plan and 30 on the paid one. Deleted accounts leave those copies when they age out, and the privacy page says so.
- Leaving Cloudflare means moving SQLite tables and rewriting the race room.

## Sources

[Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) pricing, [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [Resend](https://resend.com/pricing), [Supabase](https://supabase.com/pricing), [Convex](https://www.convex.dev/pricing), [Firestore](https://cloud.google.com/firestore/pricing).
