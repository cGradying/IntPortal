// What the group chat asks, and what the app says. The answers are the app's own sample data on Monday,
// November 16 at 11:42 AM, the same as on the phone's screens (phone/screens.gen.json).
import type { SpriteName } from "$app_lib/PixelIcon.svelte";

export type Ask = {
  /** Who asks: the sample group chat's names. */
  who: string;
  q: string;
  /** Other ways it gets asked, again. */
  also: string[];
  /** The app's answer: the big part, then the small one. */
  a: string;
  more: string;
  icon: SpriteName;
  /** One of the app's subject colours. */
  colour: string;
};

export const CHAT: Ask[] = [
  { who: "Bea", q: "anong oras tapos ng klase?", also: ["matagal pa ba to", "ilang mins pa??"], a: "18m", more: "left in class", icon: "today", colour: "#ec7189" },
  { who: "Migs", q: "kelan nga yung PETA 1?", also: ["wait may PETA??", "PETA 1 kelan pasahan"], a: "PETA 1", more: "Overdue", icon: "bell", colour: "#e8866f" },
  { who: "Ian", q: "may quiz ba today??", also: ["sure ba na quiz today", "guys quiz daw??"], a: "Pagsusulit 1", more: "Today", icon: "bell", colour: "#f5b227" },
  { who: "Kat", q: "guys kelan due ng problem set", also: ["problem set 2 pls kelan", "kelan deadline ng pset"], a: "Problem Set 2", more: "Thu", icon: "schedule", colour: "#7ea3e0" },
  { who: "Jo", q: "ano next class natin?", also: ["san na tayo after nito", "may class pa ba after"], a: "MATH 20013", more: "1PM", icon: "schedule", colour: "#5fbf9c" },
  { who: "Bea", q: "may vacant ba tayo mamaya", also: ["kain tayo, kelan vacant?", "anong oras lunch natin"], a: "1h free", more: "at 12PM", icon: "today", colour: "#7ea3e0" },
  { who: "Migs", q: "lumabas na ba grades?", also: ["may grades na daw?", "sino nakakita na ng grades"], a: "3 of 6", more: "posted", icon: "grades", colour: "#5fbf9c" },
  { who: "Kat", q: "magkano na GPA mo", also: ["pano ba icompute GPA", "aabot ba sa 1.50"], a: "1.28", more: "this term", icon: "grades", colour: "#f5b227" },
  { who: "Ian", q: "sino prof dito", also: ["name nga ulit ni sir", "sino prof sa GEED"], a: "Santos, Juan", more: "GEED", icon: "you", colour: "#ec7189" },
  { who: "Jo", q: "anong oras klase bukas?", also: ["may pasok ba bukas", "bukas anong oras"], a: "8AM", more: "PATHFIT 2", icon: "schedule", colour: "#b58ad0" },
  { who: "Kat", q: "ilang units na tapos ko", also: ["ilan units na tayo", "ilang units pa ba"], a: "26", more: "units done", icon: "check", colour: "#5fbf9c" },
  { who: "Migs", q: "pa-send ng sched pls", also: ["sino may sched", "sched pls huhu"], a: "4 classes", more: "Monday", icon: "schedule", colour: "#7ea3e0" },
  { who: "Bea", q: "review tayo? ano na inabot nyo", also: ["ano irereview", "may reviewer kayo?"], a: "5 cards", more: "due now", icon: "cards", colour: "#b58ad0" },
];
