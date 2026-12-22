// Typed wrappers over the Tauri commands in src-tauri/src/lib.rs.
// See docs/design/core-api.md.
import { invoke } from "@tauri-apps/api/core";
import type { Face } from "./study/game";

export type Weekday = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";
export const WEEKDAYS: Weekday[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface ClassSession {
  subject_code: string;
  description: string;
  faculty: string;
  day: Weekday;
  start: number;
  end: number;
  occurrence: number;
  /** The student added it (spec 061); a sync never touches it. */
  own?: boolean;
  room?: string;
}

/** Some days at one time, for an own class (the core's `own_class::Meeting`). */
export interface ClassTime {
  days: Weekday[];
  start: number;
  end: number;
}

/** A class read from a photo or text, for the student to check (spec 061 C13). */
export interface FoundClass {
  class: OwnClass;
  unsure: boolean;
}

export interface OwnClass {
  code: string;
  name: string;
  room: string;
  teacher: string;
  meetings: ClassTime[];
}

export interface SubjectGrade {
  subject_code: string;
  description: string;
  faculty: string;
  units: number;
  section_code: string;
  final_grade: string;
  grade_status: string;
  occurrence: number;
}

export interface GradeReport {
  subjects: SubjectGrade[];
  summary: Record<string, string>;
  school_year: string | null;
  semester: string | null;
}

export type Mark = "in_person" | "online" | "vacant";

/** A note with its one-line preview. `key` is `class:<code>` or `day:<date>`. */
export interface NoteItem {
  key: string;
  text: string;
  title: string | null;
  updated: number;
  /** The subject a `note:` note is filed under. Class notes get theirs from the key. */
  subject: string | null;
  pinned: boolean;
  preview: string;
  /** How many photos it holds; the bytes are read one at a time (046 C15). */
  photos?: number;
  /** LAR's last change to it can still be undone (spec 062 C14). */
  undo?: boolean;
}

export interface NotePhoto {
  id: number;
  w: number;
  h: number;
  created: number;
}

/** What a backup file holds (spec 047 C10). */
export interface BackupPreview {
  made: number;
  notes: number;
  decks: number;
  cards: number;
  syllabus_pages: number;
  own_deadlines: number;
  themes: number;
  photos: number;
}

/** Bytes by kind (spec 047 C11). The AI model's size is on its own card. */
export interface Space {
  notes: number;
  photos: number;
  decks: number;
  other: number;
}

export type Nudge =
  | { kind: "deadline"; subject: string; topic: string; more: number; overdue: boolean; url: string | null }
  | { kind: "keep_streak"; streak: number; cards: number; deck: string | null }
  | { kind: "use_the_gap"; minutes: number; cards: number }
  | { kind: "cards_due"; cards: number }
  | { kind: "target"; needed: number; target: number }
  | { kind: "day_off" }
  | { kind: "plan"; from: number; to: number; step: PlanStep | null; subject: string | null; cards: number }
  | { kind: "later"; topic: string; subject: string | null; when: string; url: string | null };

export interface PlanStep {
  id: string;
  title: string;
  when: string;
  subject: string | null;
  url: string | null;
}

export type Rating = "again" | "hard" | "good" | "easy";

export interface Memory {
  due: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  last_review: number | null;
}

export interface Card {
  id: string;
  front: string;
  back: string;
  accepted: string[];
  /** Three wrong answers LAR wrote for a quiz (spec 062 C16); absent on most cards. */
  wrong?: string[];
  memory: Memory;
}

export interface Deck {
  id: string;
  name: string;
  subject: string | null;
  cards: Card[];
}

export interface StudyOverview {
  decks: {
    id: string;
    name: string;
    subject: string | null;
    cards: number;
    due: number;
    /** Share of cards known for a week or more, 0 to 1. */
    mastery: number;
    /** Cards due on each of the next seven days, today first. */
    forecast: number[];
  }[];
  due: number;
  streak: number;
  reviews_today: number;
  /** Reviews on each of the last seven days, oldest first. */
  week: number[];
}

export type ItemKind = "lecture" | "quiz" | "exam" | "project";

export interface SyllabusItem {
  id: string;
  topic: string;
  kind: ItemKind;
  week: number | null;
  date: string | null;
  done: boolean;
}

export interface Component {
  name: string;
  weight: number;
  score: number | null;
}

export interface Plan {
  items: SyllabusItem[];
  grading: Component[];
  target: number | null;
}

export interface Tally {
  weight_total: number;
  earned: number;
  scored_weight: number;
  standing: number | null;
  equivalent: number | null;
  needed: number | null;
  target: number;
  /** Spec 042 C10; null without a grading system. */
  risk: Risk | null;
}

export type Risk =
  | { kind: "on_track" }
  | { kind: "needs"; percent: number }
  | { kind: "out_of_reach"; best: number }
  | { kind: "done"; percent: number };

/** Grade risk as one line (spec 042 C10). */
export function riskLine(r: Risk, target: number): string {
  const pct = (n: number) => `${Math.round(n)}%`;
  switch (r.kind) {
    case "on_track":
      return `On track for ${pct(target)}.`;
    case "needs":
      return `Needs ${pct(r.percent)} on what's left for ${pct(target)}.`;
    case "out_of_reach":
      return `${pct(target)} is out of reach. Best now: ${pct(r.best)}.`;
    case "done":
      return `All graded: ${pct(r.percent)}.`;
  }
}

export interface Goals {
  target_gpa: number | null;
  program_units: number | null;
}

/** Where the target GPA stands against the unposted subjects. */
export type Reach =
  | { kind: "settled" }
  | { kind: "out_of_reach" }
  | { kind: "secured" }
  | { kind: "needs"; average: number; subjects: number };

export interface TermGpa {
  school_year: string | null;
  semester: string | null;
  gpa: number;
  units: number;
  all_passed: boolean;
}

export interface Standing {
  term_gpa: number | null;
  cumulative_gpa: number | null;
  units_done: number;
  past: TermGpa[];
  personal_best: boolean;
  reach: Reach | null;
  goals: Goals;
  all_passed: boolean;
}

/** Term-wide values, and single-week overrides keyed by that week's Monday. */
export interface Layers<T> {
  term: Record<string, T>;
  weekly: Record<string, Record<string, T>>;
}

/** Where a moved class meets instead. */
export interface Slot {
  day: Weekday;
  start: number;
  end: number;
}

/** One session on one date after marks and moves. `id` is the original session's. */
export interface Meeting {
  id: string;
  session: ClassSession;
  date: string;
  mark: Mark;
  moved: boolean;
}

export interface Snapshot {
  sessions: ClassSession[];
  /** The school's name in own schedule mode (spec 061 C7). */
  school?: string | null;
  grades: GradeReport | null;
  history: GradeReport[];
  marks: Layers<Mark> & { moved: Layers<Slot> };
  colors: Record<string, string>;
  class_info: Record<string, ClassInfo>;
  goals: Goals;
  syllabus: Record<string, Plan>;
  host: string | null;
  last_synced: string | null;
  own_deadlines: OwnDeadline[];
  done: string[];
}

/** Spec 041's one deadline list: syllabus, eMabini and the student's own. */
export interface DeadlineEntry {
  id: string;
  source: "syllabus" | "mabini" | "own";
  subject: string | null;
  course: string | null;
  title: string;
  kind: ItemKind;
  due: { day: string } | { at: number };
  overdue: boolean;
  url: string | null;
}

export interface OwnDeadline {
  /** Empty for a new one. */
  id: string;
  title: string;
  subject: string | null;
  kind: ItemKind;
  date: string;
}

export interface DeadlineDraft {
  title: string;
  subject: string | null;
  kind: ItemKind;
  date: string | null;
  /** The text it was read from; a student's fixes are kept per line. */
  line?: string;
}

export interface Moment {
  date: string;
  minute: number;
}

/** One of the student's own calendar events, as busy time. */
export interface Busy {
  from: Moment;
  to: Moment;
  title: string;
}

/** One class meeting for the phone's IntPortal calendar. */
export interface ClassEvent {
  key: string;
  title: string;
  notes: string;
  date: string;
  start: number;
  end: number;
  /** A whole-day deadline (spec 041 C21). */
  all_day: boolean;
}

export type Phase = "past" | "in_session" | "upcoming";

/** What the student wrote about a class (spec 030). */
export interface ClassInfo {
  link: string | null;
  about: string | null;
}

export interface Today {
  agenda: {
    items: (Meeting & { phase: Phase })[];
    tomorrow_first: ClassSession | null;
    free_minutes_left: number;
  };
  next: { session: ClassSession; date: string; is_now: boolean; minutes_away: number } | null;
  /** Meeting link for Join, within 15 minutes of an online class (030 C4). */
  join: string | null;
  countdown: string | null;
  glance: Glance;
  glance_line: string;
}

/** The core's `Glance`, tagged by `kind`. */
export type Glance =
  | { kind: "in_session"; code: string; until: string }
  | { kind: "next_today"; code: string; when: string }
  | { kind: "sync_trouble"; message: string }
  | { kind: "thinking" }
  | { kind: "day_done"; tomorrow: string | null };

export interface Reminder {
  id: number;
  date: string;
  minute: number;
  title: string;
  body: string;
  /** Where a tap goes (spec 042): `study:<code>:5`, `note:class:<code>`, or Today. */
  open: string | null;
}

export type CampusResolution =
  | { kind: "known"; campus: { code: string | null; name: string; region: string } }
  | { kind: "unknown_code"; code: string }
  | { kind: "incomplete" };

export interface Login {
  student_number: string;
  birth_month: number;
  birth_day: number;
  birth_year: number;
  password: string;
}

export interface Course {
  id: number;
  fullname: string;
  /** `fullname` split on `_`; the whole name in `subject` when it doesn't fit. */
  subject: string;
  term: string;
  section: string;
  /** Epoch seconds. */
  start: number;
  end: number;
  /** Percent complete, when the course tracks it. */
  progress: number | null;
  url: string;
}

export interface Deadline {
  id: number;
  name: string;
  course_id: number;
  course: string;
  /** Moodle's module, such as `assign` or `quiz`. */
  kind: string;
  /** Epoch seconds. */
  due: number;
  overdue: boolean;
  url: string;
}

export interface CourseGrade {
  course_id: number | null;
  name: string;
  /** `null` while the course shows "-". */
  grade: string | null;
}

export interface MabiniData {
  courses: Course[];
  deadlines: Deadline[];
  grades: CourseGrade[];
  /** Epoch seconds. */
  last_synced: number | null;
}

export interface MabiniLogin {
  student_number: string;
  password: string;
}

export interface Tries {
  left: number;
  /** Epoch seconds when a try frees up, if none is left. */
  retry_at: number | null;
  /** The portal turned the saved login down; the student has to edit it. */
  rejected: boolean;
}

/** Whether a portal answered a plain request just now (spec 010 C40). */
export interface PortalStatus {
  up: boolean;
  /** The SIS host that answered. */
  host: string | null;
}

export type PortalField = "student_number" | "birthdate" | "password" | "school";

export interface Portal {
  id: string;
  name: string;
  school: string;
  region: string;
  status: "ready" | "opens_soon";
  theme: { ramp: string[]; accent: string };
  shape: { cols: number; rows: number; corner: "square" | "cut" | "arch" };
  motif: "swirl" | "ripple" | "bloom" | "rain" | "lattice" | "aurora";
  fields: PortalField[];
  limits: { attempts: number; window_secs: number };
  keychain_service: string;
}

export const api = {
  snapshot: () => invoke<Snapshot>("snapshot"),
  hasLogin: () => invoke<boolean>("has_login"),
  signIn: (login: Login) => invoke<Snapshot>("sign_in", { login }),
  sync: () => invoke<Snapshot>("sync"),
  loadHistory: () => invoke<Snapshot>("load_history"),
  signOut: () => invoke<void>("sign_out"),
  eraseEverything: () => invoke<void>("erase_everything"),
  setMark: (sessionId: string, week: string | null, mark: Mark | null) =>
    invoke<Snapshot>("set_mark", { sessionId, week, mark }),
  setMove: (sessionId: string, week: string | null, slot: Slot | null) =>
    invoke<Snapshot>("set_move", { sessionId, week, slot }),
  setClassInfo: (subjectCode: string, link: string | null, about: string | null) => invoke<Snapshot>("set_class_info", { subjectCode, link, about }),
  setColor: (subjectCode: string, color: string | null) => invoke<Snapshot>("set_color", { subjectCode, color }),
  week: (on: string) => invoke<Meeting[]>("week", { on }),
  setGoals: (goals: Goals) => invoke<Snapshot>("set_goals", { goals }),
  standing: () => invoke<Standing>("standing"),
  notes: () => invoke<NoteItem[]>("notes"),
  backupMake: (themes: unknown[]) => invoke<string>("backup_make", { themes }),
  backupPreview: (text: string) => invoke<BackupPreview>("backup_preview", { text }),
  backupRestore: (text: string) => invoke<unknown[]>("backup_restore", { text }),
  spaceUsed: () => invoke<Space>("space_used"),
  notesMarkdown: (key: string | null) => invoke<string>("notes_markdown", { key }),
  parseOutline: (text: string, today: string) => invoke<SyllabusItem[]>("parse_outline", { text, today }),
  cleanScan: (raw: string) => invoke<string>("clean_scan", { raw }),
  setPlan: (subjectCode: string, plan: Plan) => invoke<Snapshot>("set_plan", { subjectCode, plan }),
  tally: (components: Component[], target: number) => invoke<Tally>("tally", { components, target }),
  coach: (now: Moment, dismissed: string[], busy: Busy[] = []) =>
    invoke<{ nudge: Nudge; line: string; key: string } | null>("coach", { now, dismissed, busy, utcOffset: -new Date().getTimezoneOffset() }),
  deadlines: (now: Moment, days: number) => invoke<DeadlineEntry[]>("deadlines", { now, utcOffset: -new Date().getTimezoneOffset(), days }),
  setDone: (id: string, done: boolean) => invoke<Snapshot>("set_done", { id, done }),
  saveClass: (was: string | null, cls: OwnClass) => invoke<Snapshot>("save_class", { was, class: cls }),
  readTimetable: (lines: { text: string; x: number; y: number; w: number; h: number }[], text: string) => invoke<FoundClass[]>("read_timetable", { lines, text }),
  deleteClass: (code: string) => invoke<Snapshot>("delete_class", { code }),
  startOwn: (school: string) => invoke<Snapshot>("start_own", { school }),
  ownSchedule: () => invoke<string | null>("own_schedule"),
  leaveOwn: () => invoke<void>("leave_own"),
  saveOwn: (own: OwnDeadline) => invoke<Snapshot>("save_own", { own }),
  deleteOwn: (id: string) => invoke<Snapshot>("delete_own", { id }),
  parseOwn: (text: string, today: string) => invoke<DeadlineDraft[]>("parse_own", { text, today }),
  study: (today: string) => invoke<StudyOverview>("study", { today, utcOffset: -new Date().getTimezoneOffset() }),
  deck: (id: string) => invoke<Deck>("deck", { id }),
  saveDeck: (deck: Deck) => invoke<Deck>("save_deck", { deck }),
  deleteDeck: (id: string) => invoke<void>("delete_deck", { id }),
  parseCards: (text: string) => invoke<Card[]>("parse_cards", { text }),
  /** Saves one answer and returns the card. Practice counts toward the day and leaves the schedule alone. */
  reviewCard: (deckId: string, cardId: string, rating: Rating, today: string, how: { face: Face; ms: number; practice: boolean }) =>
    invoke<Card>("review_card", { deckId, cardId, rating, today, utcOffset: -new Date().getTimezoneOffset(), ...how }),
  /** A deck's best score (or `all`'s) before this one. A `score` that beats it is kept. */
  studyBest: (deck: string, score: number) => invoke<number>("study_best", { deck, score }),
  /** Seconds until the next review for Again, Hard, Good and Easy. */
  reviewPreview: (memory: Memory) => invoke<[number, number, number, number]>("review_preview", { memory }),
  checkAnswer: (card: Card, typed: string) => invoke<boolean>("check_answer", { card, typed }),
  distractors: (cards: Card[], index: number, seed: number) => invoke<string[]>("distractors", { cards, index, seed }),
  exportIcs: (from: string, until: string) => invoke<string>("export_ics", { from, until, utcOffset: -new Date().getTimezoneOffset() }),
  setNote: (key: string, text: string, title: string | null) => invoke<void>("set_note", { key, text, title }),
  deleteNote: (key: string) => invoke<void>("delete_note", { key }),
  photoDir: () => invoke<string>("photo_dir"),
  addPhoto: (key: string, path: string, width: number, height: number, title: string | null, subject: string | null) =>
    invoke<NotePhoto>("add_photo", { key, path, width, height, title, subject }),
  photoThumb: (id: number) => invoke<ArrayBuffer>("photo_thumb", { id }),
  setPhotoThumb: (id: number, thumb: number[]) => invoke<void>("set_photo_thumb", { id, thumb }),
  notesZip: (key: string | null) => invoke<ArrayBuffer>("notes_zip", { key }),
  notePhotos: (key: string) => invoke<NotePhoto[]>("note_photos", { key }),
  photoBytes: (id: number) => invoke<ArrayBuffer>("photo_bytes", { id }),
  deletePhoto: (id: number) => invoke<void>("delete_photo", { id }),
  setNotePin: (key: string, pinned: boolean) => invoke<void>("set_note_pin", { key, pinned }),
  setNoteSubject: (key: string, subject: string | null) => invoke<void>("set_note_subject", { key, subject }),
  larNoteChange: (key: string, change: { text?: string; title?: string; subject?: string; delete?: boolean }) =>
    invoke<void>("lar_note_change", { key, text: change.text ?? null, title: change.title ?? null, subject: change.subject ?? null, delete: !!change.delete }),
  undoLarNote: (key: string) => invoke<void>("undo_lar_note", { key }),
  entryDate: (code: string, today: string) => invoke<string>("entry_date", { code, today }),
  today: (now: Moment, syncTrouble: string | null, busy: Busy[] = []) => invoke<Today>("today", { now, syncTrouble, busy }),
  classEvents: (from: string, days: number) => invoke<ClassEvent[]>("class_events", { from, days, utcOffset: -new Date().getTimezoneOffset() }),
  reminders: (now: Moment, lead: number, days: number, prefs: { deadlines: number | null; study: number | null; utc_offset: number; warm_up: boolean; after_class: boolean; brief: boolean }) =>
    invoke<Reminder[]>("reminders", { now, lead, days, prefs }),
  portals: () => invoke<Portal[]>("portals"),
  portalStatus: (portal: string) => invoke<PortalStatus>("portal_status", { portal }),
  triesLeft: () => invoke<Tries>("tries_left"),
  mabiniSignIn: (login: MabiniLogin) => invoke<MabiniData>("mabini_sign_in", { login }),
  mabiniSync: () => invoke<MabiniData>("mabini_sync"),
  mabiniData: () => invoke<MabiniData>("mabini_data"),
  hasMabiniLogin: () => invoke<boolean>("has_mabini_login"),
  loginHint: (portal: string) => invoke<string | null>("login_hint", { portal }),
  mabiniTriesLeft: () => invoke<Tries>("mabini_tries_left"),
  mabiniSignOut: () => invoke<void>("mabini_sign_out"),
  campus: (studentNumber: string) => invoke<CampusResolution>("campus", { studentNumber }),
  demo: (today: string) => invoke<Snapshot>("demo", { today }),
};

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Unix milliseconds for a local date and minute of the day. */
export function localMs(date: string, minute: number): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, Math.floor(minute / 60), minute % 60).getTime();
}

export function moment(d = new Date()): Moment {
  return { date: isoDate(d), minute: d.getHours() * 60 + d.getMinutes() };
}

export function sessionId(s: ClassSession): string {
  const base = `${s.subject_code}-${WEEKDAYS.indexOf(s.day) + 1}-${s.start}-${s.end}`;
  return s.occurrence ? `${base}-${s.occurrence}` : base;
}

/** `8AM`, `2:30PM`, matching the core's `clock`. */
export function clock(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const h = h24 % 12 || 12;
  const p = h24 >= 12 ? "PM" : "AM";
  return m ? `${h}:${pad(m)}${p}` : `${h}${p}`;
}

export function span(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

/** One of six subject colours, stable per code: the old app's character-sum seed. */
export function subjectColor(code: string, overrides: Record<string, string> = {}): string {
  if (overrides[code]) return overrides[code];
  let sum = 0;
  for (const ch of code) sum += ch.charCodeAt(0);
  return `var(--s${(sum % 6) + 1})`;
}
