# 077 The website, fifth pass: one promise and one button

**Status:** building (every part is picked, the last one on 2026-12-27; nothing goes live before the owner says so)

## What changes for the student

The home page says one thing at a time. A promise and one button beside a phone that answers the group chat. Scrolling never swaps that phone for another: it goes to its place and stays while the screen behind it changes colour for each thing the app does. Then what it does for their memory, questions they can try the answers to, who makes it, a first look at the card that is coming, and the downloads. A button in the bar gives all of it one sound.

## Direction and references

- The owner, 2026-12-23, on BePresent's website: "I want a similar landing page, but keep what we actually need."
- What was taken from it, looked at on 2026-12-23 at 1280 px: the order of the page, two tilted phones beside one promise, a full-width band, four rows that swap sides with a saturated panel and a phone cut off by its edge, one chart, the maker's story, and one button repeated.
- What wasn't, because IntPortal doesn't have it or won't claim it: press quotes, ratings, testimonials, user counts, a white page, a second action colour.
- The owner, 2026-12-24, on the intro: "look at some references here on how we could make the intro really interesting and smooth to the scrolling information site", with Awwwards' nominees. Seventeen were looked at. What the good ones share is that the object on the first frame never leaves, and that is what was taken (C19).
- `DESIGN.md` holds: the void and its dot ground, gold for actions only, Montserrat, Source Sans 3, Pixelify for short labels, stepped corners. The panels are the app's subject colours.

## Keep

- 051 C3: no third party at load. 058: search, offline, share links. 060: the honest install steps and the page's search and link previews.
- The device's own download on the button (051 C8).
- Every fact in "Stays on your phone", and the unofficial line on the first screen.
- Only features that have shipped (`content/features.ts`). Cards first and study times aren't mentioned. The one thing shown before it exists is the card (C12), and it says "Soon" and "Coming soon".

## Behaviour

- **C1. The first screen** is one promise, one line, the gold button, "Free, in beta, and unofficial", and the phone of the story (C19). Under the promise is a table of three ruled rows in three columns: what is asked ("What time is class?"), what the group chat says ("1 or 2 ata??"), and the phone, with the answers on the same lines (1PM, Thu, 1.28). The words start where every section below starts, and the phone ends where the page ends. When the phone moves aside, each row in it says what it is about, and where it stood the group chat has only "Seen by 41". On a small screen the promise runs into the phone, and a guess stands under its question. Each line of the promise is a line at every size, and no message of the chat stands behind or beside it: the chat waits below the first screen. At 390 px wide the button is in view without scrolling. In a short window its letters stop getting smaller and the button goes on below. Without scripts it is a plain table.
- **C2. The band.** Four facts in one full-width strip: free, no account, no ads, works with no signal.
- **C3. Five chapters.** Today, free hours, a pasted chat message turned into deadlines, the study game, the grade you need. Each has one short heading, one or two short lines, and, after the first, one subject colour across the whole screen. On a wide screen the phone changes sides. On a phone it hangs off the bottom edge or the top one.
- **C4. The pasted message is real.** The message on the page, given to the app, makes the two deadlines on the page, title for title.
- **C5. One chart.** The chance of still knowing one card over 30 days, answered once against answered again when the app brings it back. It comes from the app's own scheduling formula and says it is an example. It reads by hover, by touch, by keyboard and as a table.
- **C6. The maker's story,** two or three sentences from the About page.
- **C7. The same button** on the first screen and beside the chart, named for the visitor's own device. The header keeps its "Get it".
- **C8. The first screen never holds up the page.** The words are there before any script. The phone comes in once it knows its place. Nothing on the first screen needs WebGL to be understood, and the page scrolls without dropped frames.
- **C9. Every feature is still one tap away,** through one link to `/features`.
- **C10. One phone tells the story.** It is there from the first frame (C19), and it stays put while the chapters pass. The colour spreads from the phone through the portal's own dither, and the next screen pushes in like the app's own navigation. The phone is a solid object: a metal frame with rounded corners and side buttons shows as it turns between chapters. Everything follows the scroll, so it runs backwards too. The scene fills the screen when a phone browser's bars slide away, and the words stay clear of them when they come back. A rail on the right goes to any chapter or past the story.
- **C11. Questions you can try, in a room of their own.** A sheet of dotted paper from edge to edge, the one light place on a dark page. The dark gives way to it in tiles and comes back the same way, and on a computer nothing else is on the screen while it is used. All 17 of the students' own questions are chat bubbles in four rows. The rows slide with the page and by hand. The picked one flies up to be the heading, and its topic's colour spreads from where it was pressed, in the story's square tiles. Nine are answered by a small screen that works by touch: drag the time, move the class, scan the board, set a target, answer a card, turn off the signal. A hand shows it once, and leaves the moment the visitor touches it. The other eight are answered in large words over one of the app's pixel pictures. A topic's button gathers its questions. Every answer links to the feature or to the help page. LAR isn't in this part.
- **C12. The card, soon.** The last part before the downloads is a teaser. A sample IntPortal card hangs on a lanyard, two woven straps that come down from behind a neck and meet in a crimp as wide as both, with a swivel and a snap hook under it that goes through a steel eye in the card. It is lowered in when the visitor gets there. It can be pulled, thrown and turned over, by mouse, touch or keys, and it hops when a scroll stops. A strap can only pull: aside, one is tight and the other hangs slack. The straps are elastic: pulled, they get thinner and longer and heat up from dark red to gold, and let go they throw the card back up past where it hung. As they snap, a wave runs out from the clasp through the wall's own dots, in the portal's five tones and through its dither, and embers fly off the card's edges. How far it runs follows how hard they snapped. It goes round the words, a scroll alone never sets it off, and with Reduce Motion there is none. A finger that goes down or sideways pulls the card, one that goes up scrolls the page. The hook turns on a swivel, so the straps never wind. It feels the same on every size of screen, it is close to still four seconds after it arrives, and once it hangs still it costs nothing: no frames, no work. It comes in blank, and once it hangs the ink settles into a made-up student: a first name, what they study, an ID, a level with the way to the next one, a streak and twelve badges. No grade, and no face, not even an empty frame for one.
  - *Days.* Every pull is a day of studying, and so is the button "Study a day": the streak goes up by one, and the level and the badges follow the app's own rules (069). A knock, a flip or a scroll is not a day.
  - *Four kinds,* each with its own student, layout, material, straps and metal: Paper (cream print), Metal (flat black with gold foil and an engraved rosette, a gold clasp), Clear (the wall shows through it) and Foil (a ticket whose colours turn as it does). The page doesn't say how a kind is got: that isn't decided.
  - *One into another.* Fire runs down both straps and leaves the new cloth behind it. When it reaches the card, the card dips, a wave goes through the wall, and the card burns from its hole outwards in the portal's tones, with the new one under the fire. It takes a little over a second, works on either side of the card, and can change its mind halfway.
  - *Left alone,* it shows this once: two days, then the other three kinds, and then it rests. Any touch ends that. With Reduce Motion it doesn't, and a new kind is simply there.
  -  The back says what goes on it: the streak and the level, badges earned by studying, and a link to show it to anyone. "Soon" is in the heading and "Coming soon" is on the card. The card itself is [069](069-student-card.md).
- **C13. The animation always plays.** A slow connection, a small device or a lost WebGL context changes how things are drawn, never whether the page moves. Only Reduce Motion turns the movement off.
- **C14. Things leave the screen.** In every chapter the part the words are about lifts off the phone and moves: the class card counts down, the day opens at its gaps, the message's words fly into the list, the cards are answered, the target slides. What moves shows the app's own numbers.
- **C15. One LAR at a time.** At no scroll position are two of him in view. The study game's screen has him on it, so the one beside the phone steps out until that screen is gone.

- **C16.** Withdrawn on 2026-12-24 with the portal's dive. See the decisions.
- **C17. Nothing is covered, and every chapter has its own ground.** At no window size does a piece, LAR or the rail cover a word, no piece that carries words leaves the window, and no edge of a piece runs through a line of the phone's own screen. A word on its way to the list passes over the screen, never over the list. The pieces are told how much room there is beside the phone and stay in it. Behind each chapter one shader draws a pattern that says what the chapter says, in five tones of its colour, through the portal's own dither. It stays quiet under the words.
- **C18. The study game inverts the page.** Ten cards go round the phone, and each turns over to its points as it comes to the front. When the bonus reaches x2, x3 and x4 a wave leaves the phone, and everything it passes is inverted, words included. The colours are back to normal before the next chapter arrives.
- **C19. The story's phone opens the page.** The phone on the first screen is the one that tells the story. It never leaves, changes places with another or jumps, and the scroll takes it from the first screen to the first chapter on one curve, forwards and backwards. The group chat is a wall of questions, and the phone is a window: through it every one of them is already answered. It moves with the mouse, wherever on the first screen that is and in every size of window; without one it moves aside now and then where there is room, and lets the group chat have its guess. It is a window over the chat: each answer lies exactly on the question it answers, and the edge of the phone cuts both there. That cut is the effect. Answers never move over, line up or hide to be whole. An answer is only ever inside the glass; outside it there are only questions. Now and then somebody is typing. Scrolling, the table's answers leave their lines and fall into the app, and the phone pulls the chat in: the nearest questions first and one at a time, the rest in a stream behind them, on a bend like water going down. Under the glass each one is its answer, and it lands on the part of the app that gives that answer: "18m" on the class you're in, "PETA 1" on its row under Due, "1.28" on the Grades tab. The app's first screen has been behind the glass all along, dark. It lights up in squares from every place where something lands, through the portal's fire. So nothing slides in, nothing is cut by the glass, and it runs backwards the same way.
- **C20. The story has an air.** A few things drift with the phone through every chapter, at three depths: embers, paper planes, scraps of the message, sparks, leaves. The next chapter's colour turns one into the other. None is ever over a word.
- **C21. One sound, only when asked for.** A button in the bar turns it on. It is off on every visit until then. The whole page is one piece of music, made in the browser: one key, one tempo, one small band and one tune of eight bars. Scrolling never starts another piece. It brings players in and lets them go: far away behind the group chat, all of them in the study game, only the pad and the tune at the end. What the visitor does plays in the same tune, on its next beat and in its chord: a question that gets answered, a right answer, LAR's voice, a tug on the card. It fades out when the tab is hidden and when the visitor leaves the page.
- **C22. The bar is an island.** It floats over the page with nothing behind it, so nothing on the page is cut by a strip. At the top it spans the page, and it draws in once the page scrolls. A pixel highlight glides under its links, as under the app's tabs. "Get it" is gold only while the page's own gold button is out of view. On a phone the island grows down into the menu, with the search in it.
- **C23. LAR talks, and his sculptures are back.** On the first screen he says the app's own lines, five by himself and the next one on every tap. What a line is about comes out of the phone in blocks and stands over his head: a bell, a lock, a calendar, flashcards. The chat makes way for him, and so do the title's guesses, so no message is half covered. In a short window with no room between him and the words he says nothing by himself, and what he is asked for never covers them. On a small screen the last row of the table is where he stands, so he comes once it has gone up past him. When somebody asks him for a line, the phone keeps far enough to the right that there is room for it beside him.

## Copy

- Promise: "Stop asking the group chat."
- Line: "Your classes, grades and deadlines from PUP SIS and eMabini, on your phone."
- Under the button: "Free, in beta, and unofficial. Not made by or affiliated with any school."
- Band: "Free." "No account." "No ads." "Works with no signal."
- Chapters:
  - "Everything SIS has, and the parts it never had" "Today opens on the class you're in, how long is left, and what's due."
  - "See your free hours." "The time between classes shows up as time you can use."
  - "Paste the chat. Get the deadlines." "Dates in a message become a list, next to what's due on eMabini."
  - "Study like it's a game." "Right answers in a row multiply your score. Cards come back just before you'd forget them."
  - "Know the grade you need." "Set a target, and see what the rest of the term has to be."
- The message: "Guys, reminders: / COMP 20073 Problem Set 2 due Thursday / GEED 10053 PETA 1 due Nov 20"
- Questions: "What do you want to know?" "Pick a question, then try the answer."
- Card: "Make it yours. Soon." "Your own ID, with your progress on it, to show and share with anyone." On it: "Name" "ID" "Level" "Streak" "Badges" "Coming soon". On its back: "What goes on it" "Your streak and your level" "Badges you earn by studying" "A link to show it to anyone". Under it: "Pull it and let go, or tap to turn it over."
- Chart: "Two quick reviews. Still there a month later." Ends: "95% with two reviews", "56% without". Under it: "One example card, worked out with the formula the app uses to decide when to ask you again."

## Data shape

- `site/src/lib/story.ts`: the chapters, and where each scroll position falls between two of them.
- `site/src/lib/story/*.svelte`: one file per chapter, with the pieces that leave the phone and the GLSL function of its ground. `story/pieces.css` is what the pieces share, and `story/ground.ts` is the shader that draws all five grounds and the change from one to the next.
- `site/src/lib/intro/`: `types.ts` says what an intro gives the story: how long it is, the phone's place at each point, and what stands behind the phone, on its glass and in front of it. `chat.ts` is what the group chat asks and what the app answers. `lens/` is the one the owner picked.
- `site/src/lib/lar/`: `talk.ts` picks his lines from the app's own, `forms.ts` has the sculptures as layers of blocks, and `voxels.ts` flies the blocks and draws them on a plain canvas. The page no longer needs three.js.
- `site/src/lib/story/air.ts` draws what drifts.
- `site/src/lib/sound/`: `theme.ts` is the music and who plays where. It plays into any audio context, so it can be rendered and measured. `story.ts` turns the story's scroll into places and events, and `sound.svelte.ts` turns it on and off. The music's code loads on the first press.
- `site/src/lib/content/questions.ts`: the topics, their colours, questions and answers, the page each one leads to, and which of them can be tried.
- `site/src/lib/content/grades.ts`: the posted grades and the units left behind the target slider.
- `crates/intportal-lanyard`: the lanyard's physics in Rust, with no dependencies and no standard library in the browser: 31 KB, 64 KB of memory, about 14 microseconds a frame. `lib.rs` has two chains that only pull, a clasp, and the card as a rigid body, in 600 small steps a second. `ribbon.rs` cuts the straps into slices to paint, one for a straight strap. `spark.rs` is the wave and the embers, as squares. `scripts/lanyard.sh` builds it into `site/src/lib/card/lanyard.wasm`, which is in git, so the site builds without Rust.
- `site/src/lib/card/`: `lanyard.ts` loads it one screen before the visitor gets there and paints the straps on a canvas no bigger than their reach. `Card.svelte` is the part of the page.
- `site/src/lib/content/memory.ts`: the days the card was answered and its stability after each, copied from `study::review`. A core test holds the same numbers, so a change to the formula fails there first.

## Errors

- No scripts: every section reads. The chapters are plain text in order, all the questions are listed, the button goes to the download section, and the chart shows its lines, its ends and its table. The phone is left out.
- No WebGL, or a context lost on the way: the story's ground is the chapter's flat colour. The pieces, the words and the waves work the same.

## Motion and Reduce Motion

The first screen, the phone and the colours follow the scroll. The chart draws once when it comes into view. With Reduce Motion the first screen stands still and fades as one before the first chapter comes in, and nothing drifts. The chapters fade from one to the next over a ground at rest, nothing inverts, the chart is at rest, and the card hangs still and turns over at once.

## Accessibility

- One `h1`. Each screen on the phone has a description of what it shows. The colours are decoration and are skipped.
- The rail, the topics, the questions, what can be tried and the last stop work by keyboard. The rail's last link skips the story.
- Text on the band and on the chapter colours is at least 4.5 to 1, inverted too.

## Out of scope

- The inner pages.
- Going live. It needs the owner's word, like every upload.

## Test map

| Criterion | Check |
|---|---|
| C1 to C3, C6, C7 | screenshots at 390 and 1440 px |
| C4, C5, C11, C14 | `cargo test -p intportal-core --test website`: the message, the chart, the target, the board and when a card comes back |
| C5 | keyboard and touch by hand, and with Reduce Motion on |
| C8, C13 | frame times over the whole page and the story with a 2g connection |
| C10 | `site/src/lib/story.test.ts`, screenshots of every chapter, Reduce Motion and no scripts |
| C11 | `site/src/lib/content/questions.test.ts`: every link goes to a real feature or help entry. `askGround.test.ts`. A script that picks all 17 by mouse, touch and keys, and one that takes over while the hand plays |
| C12 | `cargo test -p intportal-lanyard`: two straps meet under the neck, it is caught and falls asleep, it swings past the middle less each time, one strap tight and one slack, it follows the finger and never flies apart, it rests on its back, a scroll makes it hop and sets nothing off, it springs back and snaps, a strike is not a snap, whatever was done to it it falls asleep, the wave stays on the dots and ends, and it moves the same at 30 and 120 frames and at half the size. `site/src/lib/card/lanyard.test.ts`: the file in git is small, asks for no more memory and stops when still. `demo.test.ts`: a day counts as in the app, and there are never more badges than there are. A script that plays with it: a pull and the button are a day, a flip or a change isn't, a change of mind halfway, a change on its back, the show by itself, and with Reduce Motion. A script that turns it by tap, mouse, Enter and Space, with and without Reduce Motion. Pictures at seven sizes, without WebAssembly, and in Safari on an iPhone 18 Pro simulator |
| C15 | a script that scrolls the page at 390 and 1440 px and counts him at every step |
| C17 | a script that asks at twelve window sizes, from 360 by 640 to 1728 by 1000, and at eight points of every chapter, what is on top of each word, each piece and each line of the phone's own screen. Screenshots with Reduce Motion, without WebGL and with it lost |
| C18 | `site/src/lib/story.test.ts`: the score is the app's own, each wave starts as its answer lands, the last one puts the colours back in time, and the words keep their contrast inverted |
| C19 | `site/src/lib/intro/*/*.test.ts`, and a script that moves a mouse to seven places and measures how far each answer is from its question (0.1 px at most): also that the nearest leave first, all of them land before the first chapter, each on its own part of the app, and the whole screen is lit in time. A script that follows the phone from the first screen into the first chapter frame by frame and fails on a jump, one that finds a cut answer at nine window sizes, and screenshots at seven sizes, with Reduce Motion and with no scripts |
| C20 | the script of C17, and a picture of every chapter |
| C21 | `site/src/lib/sound/theme.test.ts`: one key, no two notes that rub. The whole page rendered to a file and measured: -22 LUFS, 4.5 LU between its loudest and quietest parts, no clipping. By ear: the owner |
| C22 | a script for the menu's focus, the highlight, the gold button, the sound button and the size of every target |
| C23 | `site/src/lib/lar/*.test.ts`, and pictures of him talking on both screens |
| Every part, cost | a script that adds up the work per second at rest and while scrolling. The card at rest asks for no frames. The page's HTML is under 300 KB, and no picture is an element per pixel |
| Every part | a script that looks for anything wider than the window at 320, 360 and 375 px, down the whole page |
| C9 and Keep | `pnpm test`, `pnpm build`, `node scripts/check-build.mjs` |

## Decisions

Round 1, picked by the owner on 2026-12-23:

- **The portal dive: keep, and combine it with the scrolling site.** The dive now opens the story (C10).
- **The pinned phone: move, combined** into the same story (C10).
- **The list of every feature: move.** On the home page, features answer the questions students have (C11). The full list stays on `/features`.
- **The campus picker: keep, and make it better** (C12).

Round 2, picked by the owner on 2026-12-23:

- **The first screen: A, the portal first.** LAR sends out his sculptures and the phone flies out on scroll (C1, C10). The owner didn't see it move, because a connection that reported itself as 3g got a still picture. It now always plays (C13).
- **The scrolling story: needs work,** more motion graphics (C14).
- **Features as questions: needs work,** a better structure, something to touch, and never two LARs in one view (C11, C15).
- **The campus road: needs work,** combined into the features or the last part, where he is really travelling (C12). The drag map and the hour slider are gone. The scroll drives the day instead.

Asked for by the owner during round 3, 2026-12-23, over a screenshot of the old handover: "can we have this portal transition into particles and then into the phone?" Built as C16. The dive is longer for it, 2.4 screens instead of 1.5.

Asked for by the owner during round 3, 2026-12-24, over a screenshot of the study game's cards lying on its heading: "work more on this part and the whole part make sure it doesnt clip and hide stuff", with shaders made for it and "maybe invert". Built as C17 and C18. The fan of cards and the patterns behind the phone, whose labels were half hidden, are gone.

Round 3, picked by the owner on 2026-12-24:

- **The portal into the phone: needs work.** "I dont like the current way the portal is formed and also the front page." A solid gate was built in its place and turned down the same day: "i dont really like it can we change it now". So the portal's dive and its particles are gone, with C16. What replaces them is C19.
- **The scrolling story: needs work,** "if we can add ambiance on this sure!" Read as what floats in the air (C20) and sound that is off until someone asks for it (C21).
- **The questions: needs work,** "more dynamic". Rebuilt as bubbles that move and answers that show themselves (C11).
- **The ride: needs work,** it was "buggy". The road was drawn and then hidden, by a style of the story's rework that reached outside the story. A test now keeps those styles inside it. The drive itself was rebuilt too: every notch of a mouse wheel had been a jolt (C12).

A review of round 4 on 2026-12-24 changed two answers to say what the app does: LAR explains a wrong answer only with his assistant on, and the app opens what it saved and syncs on a pull once there is signal. It also settled three limits:

- On a phone held sideways, 390 px high, every word of the story can be read, but the pieces that leave the phone pass below the window. C17's script covers windows from 640 px high.
- With Reduce Motion there is nothing between the first screen and the first chapter: one fade of 240 ms takes the page from one to the other.
- Safari, Firefox and a real phone haven't been tried yet.

Round 4, picked by the owner on 2026-12-24:

- **The first screen: A, look through it.** "Work more on this specifically." The answers now stay outside the glass, and scrolling floods the wall with them (C19). B, the pile, and C, the doorway, are gone, and so are the old gate and three.js.
- **LAR's talk and his sculptures: bring back** (C23).
- **The scrolling story: needs work,** "sounds we need one sound design". The sounds of the single chapters are gone. The page has one piece of music (C21).
- **The questions: needs work,** "its cool but make this more feel seperate frome other section". They have a room of their own (C11).
- **The ride: needs work,** "work on actual maps here with lar like with ways". Read as "like Waze". The painted road is gone, the campus drawings stand on the real map (C12).
- **The bar,** asked for with a picture of it cutting a message in half: "work more on the top bar" (C22).

Changed without being asked, 2026-12-24: the first chapter's background was a clock with a ray for every minute, in dark red. It could be read as the Rising Sun flag, so it is now a dial with minute marks.

Round 5, one answer so far, 2026-12-24:

- **The ride: scrapped.** "scrap tis map thing just make something new that would fit the app". The map, its files, the jeepney and the credit to OpenStreetMap are gone. The campus picker, kept since round 1, is part of what replaces it (C12).

Round 6, picked by the owner on 2026-12-24:

- **The bar (C22), LAR's talk and his sculptures (C23), the one sound (C21): keep.** They are final.
- **The first screen: needs work.** "Its bugging where everything is showing even the phone is not there", and "fix the mobile viewport". The answers that stayed outside the glass, and the flood of them on scroll, read as a fault, so they are gone (C19). On a phone the beta line is one line and the chat gets the room it freed. Under 376 px the whole page had been up to 22 px too wide.
- **The questions' room:** no pick yet.
- **Make it yours, the theme room: not picked.** "Show a blank id interactable, make it yours soon", "a floating lanyard with jiggly physics", "for now dont add any face just a really coming soon teaser". Built as C12. The theme room is gone, and with it the campus picker the owner kept in round 1. Both are in git, last in `087256c`.

Tried on 2026-12-24 and dropped: giving Safari's own strips, behind the clock and the address, the colour of the chapter. Safari reads a strip's colour once, when something first sticks to that edge, and not again. They stay dark.

Round 7, one answer so far, 2026-12-25:

- **Make it yours. Soon.** "I like the id part but make this more efficient and fix the lanyard make this 2 lanyard fix the physics use rust on this." The ID stays as it is. The lanyard has two straps, its physics are new and in Rust (C12). At rest the part had cost as much as in full swing, 168 ms of work a second, because it never stopped drawing and its light restyled everything on the card. It is 0.3 ms now. Rust makes the movement better and the maths cheap; most of the saving is from stopping.
- Found on the way: the page was 15,651 elements and 983 KB of HTML, because every pixel of every icon was an element. An icon is one path a colour now, in the app too. 3,000 elements and 246 KB, and the pictures are the same.

Round 8, one answer so far, 2026-12-25:

- **The lanyard: needs work.** "Make the lanyard more springy and a special effect." The straps are elastic, and what the snap sets off is the effect (C12). It is tied to the pull, not to a button or a timer, so it happens when somebody makes it happen, when the card first drops in, and when it is turned over.
- On a phone a finger going down had scrolled the page, so the straps could never be drawn out. The card takes that direction now.

Round 9, answered on 2026-12-25:

- **The questions' room: keep.** Final.
- **The first screen: needs work.** "Make the transition here better", with a picture of the way into the first chapter: the app's screen came up behind the glass at its own size while the phone was smaller, so its sides were cut, the chat ran out and left nothing, and the phone's shadow was a hard black box. The phone pulls the chat in now (C19). On the page's own ground the shadow is a soft one that only thins out the dots.
- **The lanyard: needs work.** "Add a mockup data where it changes the data and add a special animation and different type of ID and also fix the UI on the top of the ID connecting to the lanyard." Sample students, days that count, four kinds, the burn and the clasp are the answer (C12). This ends the blank card of round 6; the face stays off.
- Found on the way: after some changes the card swayed by less than a pixel for ever, so it never stopped drawing. The same dry friction as on its swivel now ends that, with a test for it.

Round 10, answered on 2026-12-26:

- **The ID: keep.** Final: four kinds, days that count, the burn and the clasp (C12).
- **The first screen: needs work.** "Can we change the layout, I like the effect but instead of the right and compress I want a different layout for this one." The effect stays. The phone left the right side for the middle, and the squeezing is gone: questions had shrunk on their way and piled up at the phone's edge. Three layouts to choose from (C19), each at `#intro=sideways`, `#intro=upright` and `#intro=laid` until one is picked.
- Found on the way: as the page opened, questions showed behind the headline for a moment, because the browser ran their entrance to its end after they had been told to hide.

Round 11, answered on 2026-12-26:

- **The first screen: put back.** "Its broken put it back to the previous, what I mean is like the 'stop asking the group chat', maybe we could structure or layout them differently, and yes this time it's bugging." The sideways, upright and laid down phones are gone, and the round 10 screen is back. What was asked for is how its words stand.
- What was bugging, found by going through it with a mouse and in every size of window: the phone followed the mouse and stopped between two columns, so 10 of 11 answers were cut in half for as long as a mouse was on the page (since round 4); the headline broke into "Stop / asking the / group chat." in medium windows; in short windows LAR covered the small print; a late question went behind the next headline on a phone; and the picks page, not the site, built itself twice as it opened.

While round 12 was out, on 2026-12-26: "I can't move the phone at the top screen now." To keep the answers whole it had been made to hold on to a column, which took the moving away. It moves again, and the answers slide inside the glass instead. It also has a path in windows under 1000 px wide now, where it never had one.

Then, the same day: "Fix the phone not clipping the thing behind properly, and auto structuring, put it back." The answers that slid to stay whole are gone. The phone is a window again, as in round 10. So the "cut answers" listed above as a bug were never one.

Round 13, asked for on 2026-12-26: "What if we work the 'stop asking the group chat' into the bunch of text after scrolling, with a special effect?" It can be read both ways, so both are there to try:

- **D, into the chat.** The headline comes apart in small squares, in the portal's fire, and they are messages of the chat. The phone answers those like the rest.
- **E, out of the chat.** The page opens on the chat and what the app is. Messages come apart and spell the headline, it stays long enough to read, and then it goes into the phone, whose screen lights up.
- In both, the squares pass behind the phone; only on their way into it are they in front. All of it follows the scroll and runs backwards. With Reduce Motion, without scripts, and in a window with no message to be made of, the headline simply stands there.

Round 13 got no pick, and on 2026-12-27: "I don't really know what's a unique way to add a proper homepage with a proper title, can you iterate on this more?" Round 14 was about the title itself. In each of three the phone was a part of it: three sentences with a gap that the phone fills in, the headline with the chat inside its letters, and the app's name with the phone as its last letter.

Round 14 got no pick either: "Iterate more on this, this should have a proper structure", with references from Awwwards. Measured at 1440 px, the titles started at 60 px while every section below starts at 130, and the chat lay scattered around them. Twenty-six sites were opened. What was taken, as structure only:

- [Baseline](https://www.baseline.agency/): thin ruled lines cut the first screen into columns, and every word hangs from one of them.
- [Loopsii](https://loopsii.com/): the headline stands alone on top, and the picture below it is one ruled grid.
- [SevenGrid](https://sevengrid.app/): the words start and the phone ends on the same two sides as the page, and the phone shows real rows, not a picture of an app.
- [Cerebrium](https://cerebrium.ai/): one large headline at the left, the action in one place, and nothing else.

Round 15, answered on 2026-12-27:

- **The title: the table** (C1). "I think this is enough, let's go with this now." It was the new one of the round, the one the page opened on. The titles of the rounds before are gone, and so is the switch between them.
- Found while the others were taken out: on small screens LAR was nowhere, and the chat left a hole where he would stand. He is back there (C23).

## Open questions

How a kind of ID is got (all free, by studying, or for Fame) is not decided. It belongs in 069 and 078.
