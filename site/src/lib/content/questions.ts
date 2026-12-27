// Spec 077 C11: what the app does, as the questions a student would ask. Each answer is about one
// feature that has shipped and links to its page, or to its answer on /help. The ones with a `demo`
// are answered by something to try (AskDemo); the rest by their words, over a `sprite` of the app's.
import type { SpriteName } from "$app_lib/PixelIcon.svelte";

export type Demo = "next" | "move" | "island" | "scan" | "target" | "review" | "why" | "password" | "signal";
export type Question = { q: string; a: string; to: { feature: string } | { help: string }; demo?: Demo; sprite?: SpriteName };
/** `colour` is one of the app's subject colours. */
export type Topic = { name: string; colour: string; ask: Question[] };

export const QUESTIONS: Topic[] = [
  {
    name: "Classes",
    colour: "#7ea3e0",
    ask: [
      { q: "How long until my next class?", a: "It's the first thing you see: the name, the time, the room, the teacher and a countdown. While the class runs, it counts what's left.", to: { feature: "up-next" }, demo: "next" },
      { q: "My prof moved the class. Now what?", a: "Change its time for this week or for every week, or mark it online or vacant. The schedule, reminders and calendar follow.", to: { feature: "move-a-class" }, demo: "move" },
      { q: "Will it remind me?", a: "Before each class, at the time you choose. The evening before a deadline. And on days your cards are due.", to: { feature: "reminders" }, sprite: "bell" },
      { q: "Can I see my class without opening the app?", a: "Yes. It's on the Lock Screen and the Dynamic Island on iPhone, and in the status bar on Android.", to: { feature: "next-class-outside" }, demo: "island" },
    ],
  },
  {
    name: "Deadlines and grades",
    colour: "#e8866f",
    ask: [
      { q: "Does it show what's due on eMabini?", a: "Yes, in one list with your syllabus and the ones you add yourself, overdue first.", to: { feature: "due" }, sprite: "date" },
      { q: "Can it read a photo of the board?", a: "Yes. Scan a photo or a handout, or paste a message, and pick which dates to keep.", to: { feature: "add-a-deadline" }, demo: "scan" },
      { q: "What do I need to reach my target?", a: "Set a target GPA. Grades works out what you need on the subjects still pending, and says if it's still in reach.", to: { feature: "target-gpa" }, demo: "target" },
      { q: "Is that my real GPA?", a: "It's weighted by units, for this term and overall. Pending, INC and DRP grades don't count toward it.", to: { feature: "gpa" }, sprite: "grades" },
    ],
  },
  {
    name: "Studying",
    colour: "#b58ad0",
    ask: [
      { q: "When should I review a card?", a: "When the app brings it back. Cards you know come back less often, and cards you miss come back sooner.", to: { feature: "spaced-repetition" }, demo: "review" },
      { q: "Can it make cards from my notes?", a: "With LAR's assistant on, yes: from a note, a PDF or a topic. You check them before they're saved.", to: { feature: "cards-from-notes" }, sprite: "cards" },
      { q: "Can LAR explain why I got it wrong?", a: "With LAR's assistant on, yes. After a wrong answer, he explains it from your own class notes.", to: { feature: "why" }, demo: "why" },
      { q: "Where do my notes go?", a: "Per class, per day or by name, with checklists and photos. They stay on the phone.", to: { feature: "notes" }, sprite: "tmpl" },
    ],
  },
  {
    name: "Before you install",
    colour: "#5fbf9c",
    ask: [
      { q: "Is this official?", a: "No. It's an independent student project, not made by or affiliated with any school.", to: { help: "q-is-this-official" }, sprite: "you" },
      { q: "Is my password safe?", a: "It never leaves your phone except to sign in to your school's own portal.", to: { help: "q-is-my-password-safe" }, demo: "password" },
      { q: "Can I try it without signing in?", a: "Yes. Look around opens the whole app with sample classes, grades and decks.", to: { feature: "look-around" }, sprite: "find" },
      { q: "Does it work with no signal?", a: "After one sign-in, yes. The app opens what it saved. Pull down to sync when you're back.", to: { feature: "works-offline" }, demo: "signal" },
      { q: "Why isn't it on the App Store?", a: "Publishing there needs a paid Apple developer account. Until then you can sideload it, or try it in the browser.", to: { help: "q-why-isnt-it-on-the-app-store" }, sprite: "disk" },
    ],
  },
];

export const link = (q: Question) => ("feature" in q.to ? `/features/${q.to.feature}` : `/help#${q.to.help}`);

export type Bubble = { ask: Question; topic: number };
/** The questions in the rows they slide in. Every row has one or two of each topic, so gathering a
 *  topic puts its questions under each other. */
export const ROWS: Bubble[][] = [0, 1, 2, 3].map((r) =>
  QUESTIONS.flatMap((_, i) => {
    const topic = (i + r) % QUESTIONS.length;
    return QUESTIONS[topic].ask.filter((_, n) => n % 4 === r).map((ask) => ({ ask, topic }));
  }),
);
