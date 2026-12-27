// Spec 077 C19, intro A: the group chat is a wall of questions, and the phone is a window: look through it and
// every one of them is answered, and only there: out on the wall it stays a question. Scrolling, the phone pulls the
// whole chat in: each question goes under the glass, is its answer there, and lands on the part of the app that
// answers it. The app's own first screen lights up from where they land. The title is a table whose last column is the
// phone (title.ts). LAR talks beside the phone (077 C23); the chat makes way for him.
import { CHAT } from "../chat";
import { burn } from "../../ramp";
import { clamp, smooth } from "../../story";
import { lar } from "../../lar/now.svelte";
import Talk from "../../lar/Talk.svelte";
import { cue } from "../../sound/sound.svelte";
import { between, on, type Intro, type Pose, type Room } from "../types";
import Answers from "./Answers.svelte";
import Wall from "./Wall.svelte";
import { column, css, fly, HOT, lay, leaves, lights, SLOTS, TALL, window as through, type Box, type Slot } from "./wall";
import { LEAVES, ROWS, twins } from "./title";
import "./lens.css";

/** By here the phone is in its place and its screen is whole: the first chapter lifts things off it. */
const DONE = 0.92;
/** The glass lights up in squares of this many px, in the portal's fire. */
const CELL = 4;
/** How long the sheet takes to run into place when the page opens, in ms. */
const RUN_IN = 1500;
/** How often someone starts typing, in ms. */
const TYPES = 850;
/** How far up the page has gone, in px, when the words under the title are gone on a small screen, where the phone would come down over them. */
const GONE = 40;
/** The room a sculpture takes, in px. */
const SHAPE = 124;
/** LAR, as the story draws him: his size at the phone's scale 1, how far he is from its side, and how much smaller he is on a small screen. */
const LAR = { h: 92, half: 74, beside: 72, near: 64, small: 0.78 };
/** How wide what he says is at least, in px, when somebody asked for it. */
const SAYS = 190;

export default {
  name: "lens",
  length: 2.1,
  Behind: Wall,
  Glass: Answers,
  Front: Talk,
  start(stage) {
    const el = (s: string) => stage.querySelector<HTMLElement>(s)!;
    const [wall, sheet, words, talk] = [el(".wall"), el(".sheet"), el(".words"), el(".talk")];
    const cover = stage.querySelector<HTMLCanvasElement>(".dark")!;
    const pen = cover.getContext("2d")!;
    const slab = talk.querySelector<HTMLElement>(".slab")!;
    const asks = [...wall.querySelectorAll<HTMLElement>(".q")];
    const says = [...sheet.querySelectorAll<HTMLElement>(".a")];
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const twin = twins(el(".words .title"), wall, sheet);
    /** Where the title's answers are on the wall. */
    let marks: [x: number, y: number][] = [];
    /** What stands under the title. */
    let act: Box = [0, 0, 0, 0];
    /** The phone never comes over that, so it stays until it is under the bar. */
    let stays = true;
    /** Where the title's questions end on the right, and where the group chat's guesses are. */
    let head = 0;
    let guesses: Box[] = [];
    let room: Room;
    /** Where the phone may go before the page scrolls: x and y from, to. */
    let free = [0, 0, 0, 0];
    /** How far left it goes while LAR says what he was asked for: beside him there has to be room for it. */
    let speaks = 0;
    let size = 1;
    /** The words LAR stands beside, or under on a small screen. */
    let foot: Box = [0, 0, 0, 0];
    /** Where the letters of those end on the right. */
    let edge = 0;
    /** How far the wall goes up in all. */
    let far = 0;
    let slots: Slot[] = [];
    /** When each question sets off and lands, and which are on their way or gone. */
    let goes: [number, number][] = [];
    const away = new Set<number>();
    /** The glass as it is before anything lands, when each of its cells lights up, and up to where that is painted. */
    let dark = new Uint8ClampedArray();
    let when = new Float32Array();
    let glass: ImageData;
    let lit = NaN;
    /** How many have landed. */
    let landed = 0;
    /** Which questions the phone is over, and which step aside for LAR. */
    const over = new Set<number>();
    const shy = new Set<number>();
    let types = 0;
    let began = 0;
    let last = 0;
    /** Where the phone is and where the mouse wants it, from the stage's middle. */
    let at = { x: 0, y: 0, vx: 0 };
    let want: { x: number; y: number } | null = null;

    const point = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || still.matches) return;
      const r = stage.getBoundingClientRect();
      want = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    };
    const leave = () => (want = null);
    stage.addEventListener("pointermove", point, { passive: true });
    stage.addEventListener("pointerleave", leave);

    /** Where it drifts on its own: now and then it moves aside and lets the group chat have a guess. */
    function drift(now: number) {
      const t = still.matches ? 0 : Math.max(0, now - began - RUN_IN) / 1000;
      const [, x1, y0, y1] = free;
      const x0 = lar.asked ? speaks : free[0];
      const y = y0 + (y1 - y0) * (0.5 + 0.5 * Math.sin(t * 0.45));
      const s = (t - 4) % 10;
      return { x: x1 + (x0 - x1) * (room.wide && t > 4 ? smooth(0, 0.9, s) * (1 - smooth(3.4, 4.3, s)) : 0), y };
    }

    /** Where a mouse has it. Over its own path it goes along with the mouse; from further left the whole way over moves it
     *  through the first part of the path, so that it answers to a mouse anywhere. Up and down likewise. */
    function held({ x, y }: { x: number; y: number }) {
      const [, x1, y0, y1] = free;
      const x0 = lar.asked ? speaks : free[0];
      const from = x0 + (x1 - x0) * 0.35;
      const left = -room.W / 2;
      // On a small screen there is a word above it and one below.
      const more = room.wide ? 30 : 0;
      return { x: x < from ? x0 + ((x - left) / (from - left)) * (from - x0) : Math.min(x, x1), y: y0 - more + clamp(y / room.H + 0.5) * (y1 - y0 + 2 * more) };
    }

    /** Puts LAR's talk at the top of his head, and gives back the boxes the chat has to keep out of. */
    function stand(p: number, pose: Pose): Box[] {
      const { W, H, wide, pw, ph } = room;
      const own = wide ? 1 : LAR.small;
      const k = pose.scale * own;
      const [x, y] = on(pose, wide ? 1400 : 900, -(pw / 2 + (wide ? LAR.beside : LAR.near)), ph * 0.47 - LAR.h * own).map((v, i) => v + [W, H][i] / 2);
      const shows = 1 - (wide ? smooth(0.08, 0.24, p) : smooth(0.2, 0.34, p));
      talk.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      talk.style.opacity = `${shows}`;
      talk.style.visibility = shows ? "" : "hidden";
      talk.style.setProperty("--k", k.toFixed(3));
      const side = W / 2 + pose.x - (pw / 2) * pose.scale;
      if (!wide) {
        talk.style.setProperty("--left", `${(12 - x).toFixed(1)}px`);
        talk.style.setProperty("--tail", `${(x - 12).toFixed(1)}px`);
        talk.style.setProperty("--room", `${(side - 22).toFixed(1)}px`);
      }
      const under = foot[1] + foot[3] + 6 - rise(p);
      // On a small screen the last row is over him. Until it leaves room for that, he says nothing by himself.
      const tight = !wide && y - 10 - under < 84;
      if (tight !== (talk.dataset.tight === "yes")) talk.dataset.tight = tight ? "yes" : "";
      // At first it is where he stands: he comes once it has gone up past him.
      const crowded = !wide && under > y - 6;
      stage.classList.toggle("crowded", crowded);
      if (crowded) return [];
      // Where they only just reach down to it, or leave too little room, what he says stands lower instead.
      const beside = under > y + 52 * k && x - 64 * k - edge - 16 >= 120;
      if (wide) talk.style.setProperty("--room", `${clamp(x - 64 * k - (beside ? edge + 16 : 12), 120, 264).toFixed(0)}px`);
      const him: Box = [x - LAR.half * k, y - 48 * k, 2 * LAR.half * k, (LAR.h + 60) * k];
      if (!shows || !talk.classList.contains("says")) return wide || p < 0.34 ? [him] : [];
      const [w, h] = [slab.offsetWidth, slab.offsetHeight];
      // Nor does it go out of the window at the bottom.
      const drop = wide ? Math.min(beside ? 0 : Math.max(0, under - (y + 52 * k - h / 2)), room.fold - 10 - (y + 52 * k + h / 2)) : Math.max(0, under - (y - 10 - h));
      talk.style.setProperty("--drop", `${drop.toFixed(1)}px`);
      // Beside the rows that would be far below him: he keeps quiet until the phone has moved on.
      talk.classList.toggle("mum", wide && drop > 30 && !lar.asked);
      const says: Box = wide ? [x - 64 * k - w, y + 52 * k - h / 2 + drop, w, h] : [12, y - 10 - h + drop, w, h];
      // What it is about stands over his head, or over his words where those are.
      const top = wide ? y - 24 * k - SHAPE : says[1] - 6 - SHAPE * 0.8;
      const mid = wide ? x - 8 : Math.min(x, side - 6 - SHAPE / 2);
      talk.style.setProperty("--aside", `${(mid - x).toFixed(1)}px`);
      talk.style.setProperty("--rise", `${(top - y).toFixed(1)}px`);
      const fits = wide ? mid - SHAPE / 2 > head + 8 && (mid - SHAPE / 2 > edge + 8 || top > under || top + SHAPE < foot[1] - rise(p)) : top > under;
      talk.classList.toggle("bare", !fits);
      return fits && talk.classList.contains("shape") ? [him, says, [mid - SHAPE / 2, top, SHAPE, SHAPE]] : [him, says];
    }

    /** Which questions make way, who is typing, and a note for each one the phone comes over. */
    function chat(p: number, now: number, up: number, pose: Pose) {
      const { W, H, wide, pw, ph, fold } = room;
      const [gw, gh] = [(pw / 2) * pose.scale - 12, (ph / 2) * pose.scale - 12];
      const keep = stand(p, pose);
      /** One of those is over it, or nearer than `by` px. */
      const taken = ([x, y, w, h]: Box, by: number) => keep.some(([kx, ky, kw, kh]) => x < kx + kw + by && x + w > kx - by && y < ky + kh + by && y + h > ky - by);
      // The title's guesses are the group chat's too.
      twin.guesses().forEach((e, i) => e.classList.toggle("shy", taken([guesses[i][0], guesses[i][1] - up, guesses[i][2], guesses[i][3]], 2)));
      // The chat is behind these too, and there once they are gone.
      if (!stays && up < GONE) keep.push([act[0], act[1] - up, act[2], act[3]]);
      slots.forEach((s, i) => {
        const y = s.y - up;
        if (away.has(i) || y > H || y + TALL < 0) return;
        const [dx, dy] = [s.x + s.w / 2 - W / 2 - pose.x, y + TALL / 2 - H / 2 - pose.y];
        const answered = Math.abs(dx) < gw && Math.abs(dy) < gh;
        // The higher it stands, the higher the note.
        if (answered && !over.has(i)) cue({ is: "note", at: 1 - (y + TALL / 2) / H, loud: 0.8 });
        over[answered ? "add" : "delete"](i);
        const aside = taken([s.x, y, s.w, TALL], 8);
        if (aside === shy.has(i)) return;
        shy[aside ? "add" : "delete"](i);
        asks[i].classList.toggle("shy", aside);
      });
      if (now < types || still.matches || p > 0.3) return;
      types = now + TYPES;
      const i = Math.floor(Math.random() * slots.length);
      const y = slots[i].y - up;
      if (over.has(i) || shy.has(i) || y < 0 || y > fold || now - began < RUN_IN) return;
      asks[i].classList.add("typing");
      setTimeout(() => asks[i].classList.remove("typing"), 1300);
    }

    /** Takes the questions that have set off along, and their answers with them: the glass shows the one as the other. */
    function pull(p: number, up: number, pose: Pose) {
      const { W, H, wide, pw, ph, pad } = room;
      const was = landed;
      landed = goes.filter(([, to]) => p >= to).length;
      // One note as they land, however many do at once, and higher the more of the screen there is.
      if (landed > was) cue({ is: "note", at: landed / goes.length, loud: 0.9 });
      slots.forEach((s, i) => {
        if (p <= goes[i][0] && !away.has(i)) return;
        const [x, y] = CHAT[SLOTS[i].ask].at.map((v, k) => (v / 100 - 0.5) * ([pw, ph][k] - 2 * pad));
        const [tx, ty] = on(pose, wide ? 1400 : 900, x, y);
        const f = fly(p, goes[i], [s.x + s.w / 2, s.y + TALL / 2], [tx + W / 2, ty + H / 2 + up]);
        if (f && !away.has(i)) over.delete(i);
        away[f ? "add" : "delete"](i);
        for (const e of [asks[i], says[i]]) {
          e.classList.toggle("off", !!f);
          e.style.transform = f ? `translate(${(f.x - s.w / 2).toFixed(1)}px, ${(f.y - TALL / 2).toFixed(1)}px) rotate(${f.turn.toFixed(1)}deg) scale(${f.scale.toFixed(3)})` : `translate(${s.x.toFixed(1)}px, ${s.y}px)`;
        }
      });
    }

    /** Takes the answers of the title into the app, each to where it is from. */
    function land(p: number, up: number, pose: Pose) {
      const { W, H, wide, pw, ph, pad } = room;
      twin.answers().forEach((e, i) => {
        const [x, y] = ROWS[i].at.map((v, k) => (v / 100 - 0.5) * ([pw, ph][k] - 2 * pad));
        const [tx, ty] = on(pose, wide ? 1400 : 900, x, y);
        const [ax, ay] = marks[i];
        const f = fly(p, LEAVES[i], [ax, ay], [tx + W / 2, ty + H / 2 + up], 0);
        // Its line goes with it: left behind, it would strike the answer out.
        e.parentElement!.classList.toggle("off", !!f);
        e.style.transform = f ? `translate(${(f.x - ax).toFixed(1)}px, ${(f.y - ay).toFixed(1)}px) translateX(-50%) rotate(${f.turn.toFixed(1)}deg) scale(calc(var(--k) * ${f.scale.toFixed(3)}))` : "";
      });
    }

    /** Lights the phone's own screen as far as it is at `p`. */
    function light(p: number) {
      const to = clamp(p, 0, 1);
      if (to === lit) return;
      lit = to;
      burn(glass.data, dark, when, HOT, to);
      pen.putImageData(glass, 0, 0);
    }

    /** How far the page has gone up: with its own speed at first, and to a stop. */
    const rise = (p: number) => far * (1 - (1 - clamp(p / DONE)) ** 1.5);

    return {
      size(r) {
        room = r;
        const { W, H, wide, pw, ph, end } = r;
        stage.classList.toggle("stacked", !wide);
        size = wide ? Math.min(0.92, (r.fold - r.nav - 34) / ph) : clamp(192 / pw, 0.64, 1.35);
        const right = r.words[0] + r.words[2];
        const base = stage.getBoundingClientRect().left;
        /** Where the letters of these end on the right. */
        const ends = (q: string) => Math.max(...[...words.querySelectorAll(q)].map((e) => {
          const letters = document.createRange();
          letters.selectNodeContents(e);
          return (e.matches(".get") ? e : letters).getBoundingClientRect().right - base;
        }));
        const box = (e: HTMLElement): Box => [r.words[0] + e.offsetLeft, r.words[1] + e.offsetTop, e.offsetWidth, e.offsetHeight];
        const top = box(el(".words .title"));
        act = box(el(".words .do"));
        const box0 = el(".words .title").getBoundingClientRect();
        guesses = [...words.querySelectorAll(".title .guess span")].map((e) => e.getBoundingClientRect()).map((g): Box => [g.x - base, g.y - box0.y + top[1], g.width, g.height]);
        // The rows go from one side of the window to the other.
        const lines = [...words.querySelectorAll<HTMLElement>(".title > *")].map(box).map(([, y, , h]): Box => [0, y, W, h]);
        foot = wide ? act : lines.at(-1)!;
        head = ends(".title .ask");
        edge = ends(".do > *");
        // LAR stands to the left of the phone, so in a narrow window the phone gives way for him and what he says, and for a path to move on.
        const margin = clamp(W / 20 - 8, 24, 64);
        const beside = LAR.beside + 62;
        const middle = (r.fold + r.nav) / 2;
        const meets = foot[1] + foot[3] > middle - 42 + (ph * 0.47 - LAR.h - 24) * size;
        if (wide && meets) size = Math.max(Math.min(size, 0.54), Math.min(size, (W - edge - margin - 68) / (pw + beside), (right - edge - 16 - SAYS) / (pw + beside)));
        // It is never shorter than the title, and on a small screen it is as tall.
        size = wide ? Math.max(size, (top[3] + 28) / ph) : top[3] / ph;
        const half = (pw * size) / 2;
        const tall = (ph * size) / 2;
        // At rest its right side is the page's, as the bar's is. It may go left over the guesses, but not over a question, nor over
        // what stands under the rows.
        if (wide) {
          const own = Math.min(W - margin, right) - half;
          const least = Math.max(head + 24 + half, meets ? edge + 22 + beside * size + half : 0);
          // Its top is over the headline's, and under the bar.
          const y = Math.max(r.nav + 10 + tall, Math.min(middle, top[1] + 14 + tall)) - H / 2;
          free = [Math.min(least, own) - W / 2, own - W / 2, y - 12, y + 12];
          speaks = clamp(edge + 16 + SAYS + beside * size + half - W / 2, free[0], free[1]);
        } else {
          const [x, y] = [W - 10 - half - W / 2, top[1] + top[3] - tall - H / 2];
          speaks = Math.min(x, Math.max(x - 70, head + 8 + half - W / 2));
          free = [speaks, x, y - 3, y + 3];
        }
        const from = free[1];
        stays = wide || edge + 12 < W / 2 + free[0] - half;
        if (stays) foot = act;
        const col = column(wide ? (pw - 2 * r.pad) * size : 192 - 2 * r.pad, wide);
        far = H * 1.45;
        for (const e of [...asks, ...says]) [e.style.width, e.style.fontSize] = ["", ""];
        // In a narrow column an answer has its small part under the big one. Where the widest is still too wide, the
        // letters are smaller; the icon and the room around it stay.
        const slim = col[0] < 230;
        stage.classList.toggle("slim", slim);
        stage.style.setProperty("--col", `${Math.floor(col[0])}px`);
        stage.style.setProperty("--fit", "1");
        const fixed = slim ? 62 : 84;
        stage.style.setProperty("--fit", `${Math.min(1, (col[0] - fixed) / (Math.max(...says.map((e) => e.offsetWidth)) - fixed))}`);
        // The few questions longer than that get smaller letters of their own; in a narrow column they take two lines.
        const long = asks.map((q) => (slim ? 1 : Math.min(1, (col[0] - 50) / (q.offsetWidth - 48))));
        asks.forEach((q, i) => (q.style.fontSize = long[i] < 1 ? `${(1.32 * long[i]).toFixed(3)}em` : ""));
        const widths = asks.map((q, i) => Math.ceil(Math.max(q.offsetWidth, says[i].offsetWidth)));
        const near = wide ? 28 : 22;
        // Nothing under the bar, nor under the words. For LAR it makes way (`chat`).
        const clear: Box[] = [[0, -200, W, 200 + r.nav], ...(stays ? [...lines, act] : lines).map(([x, y, w, h]): Box => [x - near, y - near, w + 2 * near, h + 2 * near])];
        // Until the page scrolls there is the title and what to do about it. The chat waits below, but for what the phone stands on.
        if (wide) {
          const [l, w] = [W / 2 + from - col[0] / 2 - 8, col[0] + 16];
          clear.push([-W, 0, W + l, r.fold - 12], [l + w, 0, 2 * W, r.fold - 12]);
        }
        slots = lay(W, far + H * 0.06, widths, clear, wide ? W / 2 + from : Math.min(W / 2 + from, W - 3 - col[0] / 2), col, !wide);
        // From where the phone is when it starts to pull.
        const [mx, my] = [W / 2 + from, H / 2 + (free[2] + free[3]) / 2 + rise(0.2)];
        // What the glass shows goes from the bottom up, so none has to cross another on its way down the screen.
        goes = leaves(
          slots.map((s) => {
            const [dx, dy] = [s.x + s.w / 2 - mx, s.y + TALL / 2 - my];
            return Math.abs(dx) < half && Math.abs(dy) < tall ? (tall - dy) / 9 : Math.hypot(dx, dy);
          }),
        );
        away.clear();
        twin.place(top, W / 2 + from, 2 * half - 2 * r.pad * size, wide);
        marks = twin.answers().map((e) => [W / 2 + from, top[1] + (e.parentElement as HTMLElement).offsetTop + e.offsetTop + e.offsetHeight / 2]);
        const [w, h] = [pw - 2 * r.pad, ph - 2 * r.pad];
        [cover.width, cover.height] = [Math.round(w / CELL), Math.round(h / CELL)];
        glass = pen.createImageData(cover.width, cover.height);
        dark = glass.data.slice().fill(255);
        for (let i = 0; i < dark.length / 4; i++) {
          // The night of the glass, with the portal's glow at its top.
          const [x, y] = [((i % cover.width) + 0.5) / cover.width, (Math.floor(i / cover.width) + 0.5) / cover.height];
          const glow = 0.55 * Math.max(0, 1 - Math.hypot((x - 0.6) / 1.2, y / 0.46) / 0.7);
          [13, 8, 18].forEach((v, k) => (dark[i * 4 + k] = v + ([122, 28, 44][k] - v) * glow));
        }
        const lands = new Map<string, number>();
        slots.forEach((_, i) => {
          const at = CHAT[SLOTS[i].ask].at.join();
          lands.set(at, Math.min(lands.get(at) ?? 1, goes[i][1]));
        });
        marks.forEach((_, i) => {
          const at = ROWS[i].at.join();
          lands.set(at, Math.min(lands.get(at) ?? 1, LEAVES[i][1]));
        });
        when = lights(cover.width, cover.height, [...lands].map(([at, t]) => [...(at.split(",").map(Number) as [number, number]), t]));
        lit = NaN;
        asks.forEach((q, i) => {
          for (const e of [q, says[i]]) {
            e.classList.toggle("on", i < slots.length);
            if (i >= slots.length) continue;
            e.style.width = `${slots[i].w}px`;
            e.style.transform = `translate(${slots[i].x.toFixed(1)}px, ${slots[i].y}px)`;
          }
          if (i < slots.length) q.style.setProperty("--in", `${Math.round(120 + 0.55 * Math.hypot(slots[i].x + slots[i].w / 2 - W * 0.7, slots[i].y - r.fold / 2))}ms`);
        });
        stage.classList.add("open");
      },
      pose(p, now) {
        began ||= now;
        const dt = Math.min(100, now - last);
        const first = !last;
        last = now;
        const own = drift(now);
        const [x0, x1, y0, y1] = free;
        const to = want ? held(want) : own;
        // With Reduce Motion nothing is drawn again until the page moves, so it is there at once.
        const k = first || still.matches ? 1 : 1 - Math.exp(-dt / (want ? 170 : 520));
        const x = at.x + (to.x - at.x) * k;
        at = { x, y: at.y + (to.y - at.y) * k, vx: first || still.matches ? 0 : at.vx + ((x - at.x) / Math.max(8, dt) - at.vx) * 0.12 };
        const lens: Pose = {
          x: at.x,
          y: at.y,
          rx: 5 - ((at.y - (y0 + y1) / 2) / room.H) * 10,
          // It leans into where it goes, like something held.
          ry: clamp(-13 + ((at.x - x0) / Math.max(1, x1 - x0)) * 10 + at.vx * 16, -26, 26),
          rz: clamp(2.5 - at.vx * 3, -6, 6),
          scale: size,
        };
        // Up or down at once, but over to its place only when the last answers are about to leave the glass: on the
        // way there it would cut through the columns.
        const { x: side, scale } = between(lens, room.end, smooth(room.wide ? 0.4 : 0.34, DONE, p));
        return { ...between(lens, room.end, smooth(0.12, DONE, p)), x: side, scale };
      },
      draw(p, now, pose) {
        const { W, H, wide, pw, ph, pad } = room;
        // With the page's own speed at first, and to a stop.
        const up = rise(p);
        pull(p, up, pose);
        land(p, up, pose);
        chat(p, now, up, pose);
        wall.style.transform = `translateY(${-up.toFixed(1)}px)`;
        // On a small screen the next words come up where the chat was, so it is gone by then.
        wall.style.opacity = wide ? "" : `${1 - smooth(0.42, 0.55, p)}`;
        words.style.transform = `translateY(${-up.toFixed(1)}px)`;
        // They are gone before they would slide under the site's bar.
        const near = act[1] - room.nav;
        const left = 1 - (stays ? smooth(near * 0.6, near + 90, up) : smooth(0, GONE, up));
        [words.style.opacity, words.style.visibility] = [`${left}`, left ? "" : "hidden"];
        if (now - began > RUN_IN + 700) stage.classList.add("ran");
        // As the page opens, the phone's own screen goes dark and the answers run up it until they meet their questions.
        const run = still.matches ? 0 : (1 - clamp((now - began) / RUN_IN)) ** 4;
        sheet.style.transform = css(through(pose, run, up + (far - up) * run, wide ? 1400 : 900, [W, H], [pw - 2 * pad, ph - 2 * pad]));
        light(Math.max(p, run));
      },
      // Brighter as they land.
      lamp: (p) => 0.55 + 0.5 * smooth(0.34, 0.8, p),
      follow: (p) => far - rise(p),
      stop() {
        stage.classList.remove("slim", "stacked", "ran", "crowded");
        twin.clear();
        stage.removeEventListener("pointermove", point);
        stage.removeEventListener("pointerleave", leave);
      },
    };
  },
} satisfies Intro;
