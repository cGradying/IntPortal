# Threat model for the online layer

Draft, 2026-12-22, for specs 070 to 073. Written before any code. Read it again when a new field is uploaded, a new way to sign in is added, or a prize stops being cosmetic.

The app is open to change by whoever holds the phone. So nothing a phone says is proof, and the server holds as little as it can.

## What is worth protecting

| Asset | What could happen | What stops it |
|---|---|---|
| Portal password | Sent to our server by mistake | The online client has no access to the vault. A test sends every kind of request and looks for the password, birthdate and student number in the bytes. |
| Who a nickname really is | A leak ties study habits to a person | No name, student number or address is stored. The student number arrives scrambled, but there are few enough of them to guess, so it is treated as personal: never logged, scrambled again at once with a key held as a Worker secret, and only that is kept. The IntPortal ID comes from a counter, not from the number. |
| Study habits | Someone watches a person's hours | Daily totals only, never a time of day or "online now". Other people's numbers change four times a day. Exact times go after eight days. Friends and league by default. |
| The profile key | A lost or copied phone | It's in the Keychain or Keystore. The recovery code, or the same PUP account with a mailbox code, replaces it and turns the old one off. |
| A confirmed ring | Claimed by a changed app, or lent | Below. |
| The ladder | Forged XP | Below. |
| People | Slurs, bullying, stalking | No typing to each other. Filtered nicknames, preset avatars, circle names from word lists, a block that works everywhere, report, one-tap pause. Someone removed for abuse can't confirm the same PUP account for a year. |
| The mail service | Our codes used to flood someone | Codes go out only for a tie. Three a day per mailbox and per profile, 90 a day in all, one listed domain. |
| Supporter keys | Guessed, used twice, or made by a fake payment message | 80 random bits, ten tries a day, only a hash kept, marked used in one step. Payment messages are checked by signature, and the same one twice makes one key. |
| Our own admin access | A stolen laptop or token | Two-factor on Cloudflare, one scoped deploy token, no student data in logs. |

## Forged confirmations

The server can't see PUP, so it takes the app's word that a sign-in worked. Someone who changes the app can send that word without signing in.

| Trick | What limits it |
|---|---|
| Claiming a made-up student number | It works until someone looks. New confirmations are capped per hour, and a burst is held for a look. |
| Claiming a real person's number first | The real student signs in later and enters the mailbox code, which takes it back. If the other side has a PUP mailbox too, the owner decides (070 C11). |
| Taking over a classmate's profile with their student number | Not possible by claiming a sign-in. It takes the recovery code or a mailbox code, and the old phone is told. |
| Many profiles for one person | One number, one profile. |
| Lending an account | Not stopped. Nothing worth lending is behind it. |

If fakes show up in the closed test, the mailbox code can be asked of everyone who joins the ladder, with one switch.

## Forged study events

| Trick | Check |
|---|---|
| Sending a total | Nothing ranked uses one. A forged streak is only a number on that person's own profile. |
| Sending the same event twice | The id is unique. A repeat does nothing. |
| Future or old dates | Turned down past one day ahead or seven days back. |
| Ten answers at the same second | One person's answers can't overlap, or add up to more time than passed. |
| Answering in 0.2 s | Under 1 s earns nothing. |
| The same card all day | A card earns once a day. |
| Pasting in piles of new cards | A card earns 2 XP on the day it's added. It still pays when it comes back: in a simulated term, 18 junk cards a day climbed every week. It took about 60 answers a day, so it isn't the easy way, but it works. Held for a look when many cards are near-copies or answered at one speed. |
| Setting the clock back to fill a gap | Each event has a running number. A day can't be earlier than the one before it. |
| A script that acts human | It passes. The ceiling is 400 XP a day, so it gains what a very hard-working student does. |
| Two-card decks, perfect timing | Held for a person to look at. Never an automatic ban. |
| Editing a backup file | A restore brings events back only where they're valid, and the server already has its own. |

A patient cheat still wins a week now and then. That is why prizes are looks, and why this model is read again before that changes.

## Rules for the code

- Every request is signed, with a time and a one-use number, and refused after five minutes. The time is the server's: the phone learns the difference from the last reply, so a wrong phone clock still works.
- Every query takes the account from the signature, never from the body. A test tries each route as someone else.
- Logs hold the route, the status and the time taken. Never a body, a nickname or an address.
- A missing secret stops the server from starting.
- Deleting is a real delete, and a test checks every table.
- One switch turns off each part (ladder, races, sharing, new profiles) with no app update.

## Not covered

- Someone reading the student's own unlocked phone.
- Cloudflare or the mail service being broken into. Both are named in the privacy page.
- A student showing their own profile to people they shouldn't.
