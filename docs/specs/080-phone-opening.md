# 080 The phone opens

**Status:** building (the owner asked for it, 2026-12-30, with a picture of answers cut in half under the glass)

## What changes for the student

On the home page, the group chat falls apart into pixels, the pixels open a portal in the phone, and the app is there. The app on that phone is the app's own interface, sharp at every size, not a picture of it. Nothing on it is cut in half.

## Direction and references

- The owner, 2026-12-30: "furnish the phone animation in the website, it looks like a lot of clipping, redo the whole UI and make sure it looks good in multiple viewports. It should be a functionable 1 to 1, but not the function, just the front". "Integrate where those texts fade into pixels or particles that would open a cinematic portal and open the app, instead of a manual transition. Also let's work on the sfx on this transition."
- It replaces the way the chat goes into the phone in [077](077-website-v5.md) C19, and the pictures and pieces of its C10 and C14.

## Keep

- The first screen as it is before it scrolls: the table, the phone as a window that follows the mouse, LAR and what he says, the button.
- The five chapters, their words, colours and grounds, the rail, the one theme and its button, off until asked for.
- No figure and no flight through a portal: it opens on the phone, and the visitor stays where they are.

## Behaviour

- **C1. The page scrolls like a page first.** The title goes up with it and the group chat comes from below, at the page's own speed. The phone answers what passes behind it, as before. Now that the page moves, it stops on one whole column of the chat, and the answers next to that column leave, so none is a sliver at its side. At rest nothing changes: there the cut at its edge is the effect (077 C19).
- **C2. Then it plays by itself.** Once the title is gone, the opening runs on its own clock, 3.7 seconds, whatever the wheel does. Scrolling on makes it faster, down to about one second, never slower, and never skips to a half-open app. A page opened again further down starts with the app already open. Scrolling back to the title plays it backwards, quickly.
- **C3. The text falls apart.** Every bubble and answer turns into its own pixels where it stands, and they come loose, nearest the phone first. They flow into the glass like one soft cloth, as fine dust, neighbours together, warming up through the portal's colours. Nothing circles the phone, nothing flies in straight rays, and LAR stays clear of it.
- **C4. The portal opens.** The glass fills with the portal's fire. When the last pixels are in, there is one held moment, then it opens from the middle outwards. A ring of light runs over the page's dots, and the phone answers with one push.
- **C5. The app opens in it.** Its own parts come in as the portal gets to them, from the middle outwards, and the phone goes to its place for the first chapter. It ends in exactly the pose the page goes on from, wherever the page has been scrolled to by then, and the same the other way round. When the visitor scrolled on meanwhile, the story goes after the page from standing still, and the first turn is slow and shallow.
- **C6. Nothing is cut.** From the moment it falls apart until the chapter has settled, no text is cut by the phone's edge, by the window or by another text. No bubble is ever on top of the app.
- **C7. The app's own interface.** Every screen on the phone is recorded from the app itself: its text is text, its icons are drawings, at any size and pixel density. A script (`scripts/site-screens.mjs`) records it again when the app changes, and `--check` fails when it has. The study round has eleven cards: the app's sample deck has the first five, and the other six are other words on the same card.
- **C8. What lifts off the phone is the interface itself,** never a copy over a hole. It stays readable, whole, and clear of the words.
- **C9. One layout on small screens.** The words are on top and the phone under them in every chapter, and its screen is scrolled to the part the words are about. A small phone held sideways has them side by side. Turning the phone keeps the place in the story.
- **C10. Every window from 320 to 2560 px,** upright and sideways, short and tall. In a low, wide window the words stand in the part that shows. A row of the app shows as soon as all of it fits, also when the browser's bars go.

## Sound

Only while the page's sound is on. All of it is made in the browser, in the theme's key.

- **C11.** The text falls apart in fine grains, panned to where it stands. The gathering is one rising breath with a low note under it. The opening is a soft deep hit, a chord of the theme's glass, and air. The app's parts land on quiet notes of the same chord. The theme ducks for it and comes back.
- **C12.** Each part of the sound starts with what is seen, so it stays in time when the opening runs faster. Backwards it is one short breath.

## Motion and Reduce Motion

With Reduce Motion nothing falls apart: the first screen fades to the first chapter, as in 077. Without WebGL the bubbles fade, and the portal opens in the glass all the same.

## Test map

| Criterion | Check |
|---|---|
| C1, C2, C5 | `site/src/lib/intro/lens/clock.test.ts`, and the built site with a wheel, a finger, a fast scroll, the rail, and back to the top |
| C6, C8, C9, C10 | the built site at 17 window sizes from 320x480 to 2560x1440: pictures of the opening and every chapter, and a script that looks for words cut by the window or under the phone; Safari on a simulated iPhone |
| C7 | `site-screens.mjs --check`: every word, place and style of the recording against the app, and its pictures pixel by pixel |
| C5, the pose | the phone's angle, place and size frame by frame on a stopped clock, for a short scroll, a long one and back up: no turn faster than about 100 degrees a second, no jump between two frames |
| speed | every frame through the whole story, down and back up, at 2x and on a phone slowed four times: 60 a second |
| C11, C12 | `site/src/lib/sound/*.test.ts`, and the cues rendered to a file: length, loudness, key, and when each starts |

## Decisions

- 2026-12-30, the owner on the first version, where the pixels circled the phone in a ring: "make the particle more smooth instead of like a orbit type". The ring, the spiral in the glass and the coarse grid the pixels moved on are gone.
- 2026-12-30, the owner: "its suddenly flip the phone after the animation make sure its smooth". It turned 14 degrees in one frame when the opening ended, and whipped round when the page had been scrolled on. Both are gone (C5).
- 2026-12-30: two pieces of the old chapters are gone, because the app has neither: the "4h free today" chip and the wheel of points. Keep, port or drop is the owner's.
- 2026-12-30: in the chapter on grades the sentence follows the target as it moves; the app writes it after Save.
- On small screens a few bubbles of the chat stand elsewhere on the first screen than before, so that whole answers fit the glass.

## Open questions

None.
