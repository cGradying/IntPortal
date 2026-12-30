// Spec 077 C19, intro A, and 080: the group chat is a wall of questions, and the phone is a window: look through it and
// every one of them is answered, and only there: out on the wall it stays a question. The page scrolls the title away
// and brings the chat up; then all of it falls apart into pixels (swarm.ts), they open a portal on the phone's glass
// (portal.ts), and the app is there. That part runs on its own clock (clock.ts). The title is a table whose last column
// is the phone (title.ts). LAR talks beside the phone (077 C23); the chat makes way for him.
import { clamp, smooth } from "../../story";
import { lar } from "../../lar/now.svelte";
import { cue } from "../../sound/sound.svelte";
import { FLOOR, TALL as SCREEN } from "../../phone/screens";
import { between, on, type Intro, type Pose, type Room } from "../types";
import Answers from "./Answers.svelte";
import Before from "./Before.svelte";
import Wall from "./Wall.svelte";
import { ENTER, falls, pace, share, T, tick, type Way } from "./clock";
import { portal } from "./portal";
import { crumble, swarm, type Cells, type Drawn } from "./swarm";
import { column, css, lay, SLOTS, TALL, window as through, type Box, type Slot } from "./wall";
import { twins } from "./title";
import "./lens.css";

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
/** How long after one part of the app the next one comes in, in ms. */
const PART = 62;
/** The chat brakes over its last stretch of this many px, and has `LEFT` of them to go when it starts to fall apart; it settles in
 *  about this many ms. */
const BRAKE = 120;
const LEFT = BRAKE / Math.E;
const SETTLES = 160;
/** What the sound knows before it starts: `gather` is how long it still thinks the pixels gather, in ms. */
const nothing = () => ({ gather: Infinity, open: false, parts: 0 });

export default {
  name: "lens",
  length: 2.1,
  Behind: Wall,
  Glass: Answers,
  Front: Before,
  start(stage) {
    const el = (s: string) => stage.querySelector<HTMLElement>(s)!;
    const [wall, sheet, words, talk] = [el(".wall"), el(".sheet"), el(".words"), el(".talk")];
    const glass = portal(stage.querySelector<HTMLCanvasElement>(".dark")!);
    const points = stage.querySelector<HTMLCanvasElement>(".swarm")!;
    let pixels = swarm(points, () => {
      // The browser has taken the graphics back, and would show the canvas as a white sheet.
      [pixels, points.hidden] = [null, true];
      stage.classList.add("bare-hands");
    });
    const screen = el(".screen");
    stage.classList.toggle("bare-hands", !pixels);
    const slab = talk.querySelector<HTMLElement>(".slab")!;
    const asks = [...wall.querySelectorAll<HTMLElement>(".q")];
    const says = [...sheet.querySelectorAll<HTMLElement>(".a")];
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const twin = twins(el(".words .title"), wall, sheet);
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
    /** Where a column of the chat is right behind the glass, and how far it is to the next one. */
    let home = 0;
    let stride = 1;
    /** The column it stops on. */
    let whole = 0;
    /** How big the phone is once the page scrolls: on a small screen it steps forward, so a whole answer fits its glass. */
    let near = 1;
    /** How far left it goes while LAR says what he was asked for: beside him there has to be room for it. */
    let speaks = 0;
    let size = 1;
    /** The words LAR stands beside, or under on a small screen. */
    let foot: Box = [0, 0, 0, 0];
    /** Where the letters of those end on the right. */
    let edge = 0;
    let slots: Slot[] = [];
    /** The opening's clock in ms, and the px of scrolling that start it. */
    let ms = 0;
    let way: Way = { from: 1, to: 2 };
    /** Where the page is, where it is seen to be, and how long the last frame took. */
    let page = { px: 0, seen: 0, dt: 0 };
    /** The window has another size: a clock that runs goes on, and the phone is where it belongs now. */
    let resized = false;
    /** The pixels of the questions and of the answers, read once for a size, and when each bubble comes apart. */
    let cells: [Cells, Cells] | null = null;
    let starts: number[] = [];
    let loaded = false;
    let apart = 0;
    /** What the sound was last told. */
    let told = nothing();
    /** The app's own parts, which come in one after the other as the portal gets to them: from the middle out. */
    let parts: HTMLElement[] = [];
    /** Which questions the phone is over, and which step aside for LAR. */
    const over = new Set<number>();
    const shy = new Set<number>();
    /** The middle of the column behind the glass once the phone has stopped on one: the answers next to it leave, or they
     *  would show as slivers at its sides. NaN while it still goes along with the mouse. */
    let stops = NaN;
    /** It is about to begin: the answers that would be half under the glass's top or bottom edge leave too. */
    let soon = false;
    const leaves = new Set<number>();
    let types = 0;
    let began = 0;
    let last = 0;
    /** Where the phone is and where the mouse wants it, from the stage's middle. */
    let floor = 0;
    let at = { x: 0, y: 0, vx: 0 };
    /** The phone as the window it was when the chat fell apart: that is where the pixels go back to. */
    let lens: Pose = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1 };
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
      const under = foot[1] + foot[3] + 6 - rise();
      // On a small screen the last row is over him. Until it leaves room for that, he says nothing by himself.
      const tight = !wide && y - 10 - under < 84;
      if (tight !== (talk.dataset.tight === "yes")) talk.dataset.tight = tight ? "yes" : "";
      // At first it is where he stands: he comes once it has gone up past him.
      // Nor is there room for him where he would be half out of the window.
      const crowded = !wide && (under > y - 6 || x < LAR.half * k + 2);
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
      const fits = wide ? mid - SHAPE / 2 > head + 8 && (mid - SHAPE / 2 > edge + 8 || top > under || top + SHAPE < foot[1] - rise()) : top > under;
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
        if (y > H || y + TALL < 0) return;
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

    /** Every bubble as it is drawn, to be drawn again as pixels: read off the page, so the two are the same. */
    function drawn(all: HTMLElement[]): Drawn[] {
      return slots.map((s, i) => {
        const e = all[i];
        const own = getComputedStyle(e);
        const words = [...e.querySelectorAll<HTMLElement>(".it, b, span:not(.it)")].flatMap((w) => {
          const css = getComputedStyle(w);
          const font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
          const text = w.textContent!;
          // A question in a narrow column has two lines.
          const lines = w.classList.contains("it") && w.offsetHeight > parseFloat(css.fontSize) * 1.9 ? broken(w) : [text];
          return lines.map((text, n) => ({ text, font, colour: css.color, spacing: css.letterSpacing === "normal" ? "0px" : css.letterSpacing, x: w.offsetLeft, y: w.offsetTop + (w.offsetHeight * (n + 0.5)) / lines.length }));
        });
        const svg = e.querySelector("svg");
        const size = svg ? parseFloat(svg.getAttribute("width")!) : 0;
        const icon = svg ? { x: parseFloat(own.paddingLeft), y: (TALL - size) / 2, size, paths: [...svg.querySelectorAll("path")].map((q) => ({ d: q.getAttribute("d")!, colour: getComputedStyle(q).fill })) } : undefined;
        return { box: [s.x, s.y, s.w, TALL], fill: own.backgroundColor, corners: [24, 24, 24, 8], words, icon };
      });
    }
    /** The lines a text stands on. */
    function broken(e: HTMLElement) {
      const out: string[] = [];
      const range = document.createRange();
      const node = e.firstChild!;
      let top = NaN;
      for (const m of node.textContent!.matchAll(/\S+/g)) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const y = Math.round(range.getBoundingClientRect().top);
        if (Math.abs(y - top) > 4 || Number.isNaN(top)) out.push(m[0]);
        else out[out.length - 1] += ` ${m[0]}`;
        top = y;
      }
      return out;
    }

    /** The phone on the stage: its middle, half its size, its corners as they are seen, and LAR beside it. */
    function outline(pose: Pose, by = 0) {
      const { W, H, wide, pw, ph } = room;
      const see = (x: number, y: number) => on(pose, wide ? 1400 : 900, x, y).map((v, i) => v + [W, H][i] / 2) as [number, number];
      const [x, y] = [pw / 2 + by, ph / 2 + by];
      // On a small screen he has left by then.
      const keep: [number, number, number] = wide ? [...see(-(pw / 2 + LAR.beside), ph * 0.47 - LAR.h * 0.5), LAR.half * 0.8 * pose.scale] : [-1e4, -1e4, 1];
      return { keep, mid: see(0, 0), half: [(pw / 2) * pose.scale, (ph / 2) * pose.scale] as [number, number], quad: [see(-x, -y), see(x, -y), see(x, y), see(-x, y)] };
    }
    const inside = (quad: [number, number][], x: number, y: number) => quad.every(([ax, ay], i) => {
      const [bx, by] = quad[(i + 1) % 4];
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
    });

    /** The chat as pixels. */
    const read = () => void (cells ??= [crumble(drawn(asks), room.W, floor), crumble(drawn(says), room.W, floor)]);
    let reading = 0;
    /** Takes what can be seen of the chat as pixels, right before it comes apart. */
    function load() {
      loaded = true;
      apart = 0;
      const { pad, H } = room;
      clears();
      // Where everything is once the chat has settled, so that no bubble lacks what was still under an edge.
      const up = way.from;
      const phone = outline(lens);
      starts = falls(slots.map((s) => {
        const [x, y] = [s.x + s.w / 2, s.y - up + TALL / 2];
        return y < -TALL || y > H + TALL ? 1e5 : Math.hypot(x - phone.mid[0], y - phone.mid[1]);
      }));
      if (!pixels) return;
      read();
      const [glazed, body] = [outline(lens, -pad).quad, outline(lens, 4).quad];
      /** How much of a bubble is on that part of the phone: all, nothing, or this says it pixel by pixel. */
      const on = (quad: [number, number][], i: number) => {
        const [x, y, w] = [slots[i].x, slots[i].y - up, slots[i].w];
        const corners = [[x, y], [x + w, y], [x, y + TALL], [x + w, y + TALL]].map(([x, y]) => inside(quad, x, y));
        if (corners.every(Boolean)) return true;
        const [xs, ys] = [0, 1].map((k) => quad.map((c) => c[k]));
        if (x > Math.max(...xs) || x + w < Math.min(...xs) || y > Math.max(...ys) || y + TALL < Math.min(...ys)) return false;
        return (x: number, y: number) => inside(quad, x, y);
      };
      pixels.load(
        [
          {
            cells: cells![0],
            seen: (i) => {
              if (shy.has(i)) return false;
              const covered = on(body, i);
              return typeof covered === "boolean" ? !covered : (x, y) => !covered(x, y);
            },
          },
          { cells: cells![1], seen: (i) => !leaves.has(i) && on(glazed, i) },
        ],
        starts, up, H, phone.mid,
      );
    }

    /** Everything that runs on the opening's clock. */
    function open(up: number, pose: Pose) {
      // With Reduce Motion, and further down the page, it is over at once, and there is nothing to take apart.
      if (ms && ms < T.end && !loaded) load();
      if (!ms) [loaded, starts] = [false, []];
      const { W } = room;
      // A bubble is gone the moment its pixels are there.
      const gone = ms ? starts.filter((t) => ms >= t).length : 0;
      if (gone !== apart || !ms) {
        slots.forEach((s, i) => {
          const off = !!ms && ms >= starts[i];
          if (off === asks[i].classList.contains("gone")) return;
          if (off && going && starts[i] < 1e4) cue({ is: "apart", at: clamp((s.x + s.w / 2) / W) });
          for (const e of [asks[i], says[i]]) e.classList.toggle("gone", off);
        });
        apart = gone;
      }
      stage.classList.toggle("opening", !!ms && ms < T.end);
      if (ms && ms < T.end) pixels?.draw(ms, up, outline(pose));
      else pixels?.clear();
      // The app comes towards the glass as it opens, and its parts come in from the middle out.
      const near = 1 - (1 - clamp((ms - T.open) / 900)) ** 3;
      screen.style.setProperty("--near", ms && ms < T.end ? near.toFixed(4) : "1");
      parts.forEach((e, i) => {
        const k = !ms || ms >= T.end ? 1 : clamp((ms - T.parts - i * PART) / 360);
        const e1 = 1 - (1 - k) ** 3;
        [e.style.opacity, e.style.translate] = k === 1 ? ["", ""] : [`${e1.toFixed(3)}`, `0 ${((1 - e1) * 34).toFixed(1)}px`];
      });
      tell();
    }

    /** Which way the clock runs. */
    let going = true;
    /** The sound of it. Each part starts with what is seen. */
    function tell() {
      if (!going) return;
      const left = (T.open - ms) / pace(ms, page.px, way);
      // It hears about it again when the opening will come much sooner than it was told, but not right before it.
      told.gather -= page.dt;
      if (ms >= T.gather && left > 150 && left < told.gather * 0.7) {
        cue({ is: "gather", long: left / 1000 });
        told.gather = left;
      }
      if (ms >= T.open && !told.open && ms < T.end) {
        told.open = true;
        cue({ is: "open" });
      }
      const n = Math.min(10, parts.length, Math.floor((ms - T.parts) / PART) + 1);
      if (ms >= T.parts && ms < T.end && n > told.parts) cue({ is: "part", n: (told.parts = n) - 1 });
    }

    /** How far the page has gone up: with its own speed, braking softly at the end. Running backwards it comes down
     *  again before the clock is at 0, so that the title is there when the chat is whole. */
    const rise = () => {
      if (still.matches) return page.px;
      const brakes = (y: number) => (y < way.from - BRAKE ? y : way.from - BRAKE * Math.exp((way.from - y) / BRAKE - 1));
      const own = brakes(Math.min(page.seen, way.from));
      return own + (way.from - LEFT - own) * smooth(0, 1500, ms) + LEFT * (1 - Math.exp(-ms / SETTLES));
    };

    /** Which answers leave, now that the phone has stopped on a column, or is about to be opened. */
    function clears() {
      leaves.clear();
      const { quad } = outline(lens, -room.pad);
      const [top, bottom] = [Math.max(quad[0][1], quad[1][1]) + 6, Math.min(quad[2][1], quad[3][1]) - 6];
      slots.forEach((s, i) => {
        const y = s.y - way.from;
        const cut = soon && y + TALL > top - 6 && y < bottom + 6 && (y < top || y + TALL > bottom);
        if (Math.abs(s.x + s.w / 2 - stops) > stride / 2 || cut) leaves.add(i);
        says[i].classList.toggle("beside", leaves.has(i));
      });
    }

    return {
      size(r) {
        room = r;
        const { W, H, wide, pw, ph } = r;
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
        near = wide ? size : Math.max(size, 192 / pw);
        const col = column((pw - 2 * r.pad) * near, wide);
        // The title and what stands under it are gone under the bar before the chat falls apart.
        // In a very low window it begins before that: there is no more page to scroll.
        way = { from: Math.min(r.lead - 100, Math.max(...(stays ? [...lines, act] : lines).map(([, y, , h]) => y + h)) - r.nav + 12 + LEFT), to: r.lead };
        floor = way.from + H + 20;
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
        [home, stride] = [wide ? from : W / 2 - 10 - (near * pw) / 2, col[0] + col[1]];
        const by = wide ? 28 : 22;
        // Nothing under the bar, nor under the words. For LAR it makes way (`chat`).
        const clear: Box[] = [[0, -200, W, 200 + r.nav], ...(stays ? [...lines, act] : lines).map(([x, y, w, h]): Box => [x - by, y - by, w + 2 * by, h + 2 * by])];
        // Until the page scrolls there is the title and what to do about it. The chat waits below, but for what the phone stands on.
        if (wide) {
          const [l, w] = [W / 2 + from - col[0] / 2 - 8, col[0] + 16];
          clear.push([-W, 0, W + l, r.fold - 12], [l + w, 0, 2 * W, r.fold - 12]);
        }
        slots = lay(W, floor, widths, clear, W / 2 + home, col, !wide);
        twin.place(top, W / 2 + from, 2 * half - 2 * r.pad * size, wide);
        glass.size(pw - 2 * r.pad, ph - 2 * r.pad);
        pixels?.size(W, H);
        [cells, loaded, stops, soon, resized] = [null, false, NaN, false, true];
        leaves.clear();
        for (const e of says) e.classList.remove("beside");
        // Read while nothing else is going on, so the page doesn't stop for it when it starts.
        clearTimeout(reading);
        if (pixels && !still.matches) reading = window.setTimeout(read, 900);
        parts = [...screen.querySelectorAll<HTMLElement>(".layer:first-child [data-part]:not(.spare)")]
          .map((e) => ({ e, y: parseFloat(e.style.top), h: parseFloat(e.style.height) }))
          .filter(({ e, y }) => !["ground", "status", "fade", "home"].includes(e.dataset.part!) && (y < FLOOR || ["now", "tabs"].includes(e.dataset.part!)))
          .sort((a, b) => Math.abs(a.y + a.h / 2 - SCREEN / 2) - Math.abs(b.y + b.h / 2 - SCREEN / 2))
          .map(({ e }) => e);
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
      time(px, seen, dt) {
        // With Reduce Motion there is only before and after.
        if (still.matches) {
          page = { px, seen: px, dt: 0 };
          ms = px >= way.to / 2 ? T.end : 0;
          return clamp(px / way.to);
        }
        const fresh = dt < 0;
        const before = ms;
        // Opened again in the middle of the page: it has already happened. A new window size stops nothing.
        if (fresh) ms = resized && ms > 0 && ms < T.end ? ms : px >= way.from ? T.end : 0;
        // It starts when the title is seen to be gone, not when the wheel has asked for it, and runs backwards once the
        // story is seen to be back at it.
        else ms = tick(ms, ms ? Math.max(px, seen) : seen, way, dt);
        page = { px, seen, dt: Math.max(0, dt) };
        const back = ms < before;
        if (going && back && !fresh) cue({ is: "back" });
        going = !back;
        if (back || !ms) told = nothing();
        return share(ms, seen, way);
      },
      pose(p, now, end) {
        began ||= now;
        const dt = Math.min(100, now - last);
        const first = !last;
        last = now;
        const [x0, x1, y0, y1] = free;
        // With Reduce Motion nothing is drawn again until the page moves, so it is there at once.
        const once = first || resized || still.matches;
        resized = false;
        // While it opens it answers to nobody: the pixels know it where it was.
        if (!ms || once) {
          const to = want ? held(want) : drift(now);
          const k = once ? 1 : 1 - Math.exp(-dt / (want ? 170 : 520));
          const x = at.x + (to.x - at.x) * k;
          at = { x, y: at.y + (to.y - at.y) * k, vx: once ? 0 : at.vx + ((x - at.x) / Math.max(8, dt) - at.vx) * 0.12 };
        }
        // Once the page scrolls it stops where a whole column of the chat is behind the glass, so no answer is cut.
        // It chooses that as the page leaves the top, and keeps to it.
        const gone = smooth(0.02, 0.14, p);
        if (!gone || once) {
          whole = home + Math.round((at.x - home) / stride) * stride;
          if (!room.wide || whole < x0 - 1 || whole > x1 + 1) whole = home;
        }
        lens = {
          x: at.x + (whole - at.x) * gone,
          y: at.y + ((near - size) * room.ph * gone) / 2,
          rx: 5 - ((at.y - (y0 + y1) / 2) / room.H) * 10,
          // It leans into where it goes, like something held.
          ry: clamp(-13 + ((at.x - x0) / Math.max(1, x1 - x0)) * 10 + at.vx * 16, -26, 26),
          rz: clamp(2.5 - at.vx * 3, -6, 6),
          scale: size + (near - size) * gone,
        };
        const stop = gone > 0.5 ? room.W / 2 + whole : NaN;
        const next = p > ENTER * 0.8;
        if (!Object.is(stop, stops) || next !== soon) {
          [stops, soon] = [stop, next];
          clears();
        }
        if (!ms) return lens;
        const { nav, wide, ph, H, fold } = room;
        // It turns to the front and goes to the middle while everything flows into it, and trembles a little.
        const tall = Math.min(H, fold + nav) - nav;
        const mid: Pose = { x: 0, y: nav + tall / 2 - H / 2, rx: 0, ry: -7 * Math.cos(ms / 900), rz: 0, scale: Math.min(wide ? 0.9 : 1.6, (tall * 0.84) / ph, (0.8 * room.W) / room.pw) };
        const shake = 1.5 * smooth(1300, T.hush, ms) * +(ms < T.open);
        const turned = between(lens, mid, smooth(260, 1650, ms));
        const s = (ms - T.open) / 1000;
        // One push as it opens, and into its place.
        const push = s > 0 ? 0.075 * Math.sin(Math.min(1, s * 2.1) * Math.PI) * Math.exp(-s * 0.9) - 0.03 * Math.exp(-s * 9) : -0.03 * smooth(T.hush - 200, T.open, ms);
        const goes = between(turned, end, smooth(T.open + 180, T.end - 40, ms));
        return { ...goes, x: goes.x + shake * Math.sin(ms * 0.071), y: goes.y + shake * Math.cos(ms * 0.083), scale: goes.scale * (1 + push) };
      },
      draw(p, now, pose) {
        const { W, H, wide, pw, ph, pad } = room;
        const up = rise();
        open(up, pose);
        if (!ms) chat(p, now, up, pose);
        else if (talk.style.visibility !== "hidden") [talk.style.opacity, talk.style.visibility] = ["0", "hidden"];
        wall.style.transform = `translateY(${-up.toFixed(1)}px)`;
        words.style.transform = `translateY(${-up.toFixed(1)}px)`;
        // They are gone before they would slide under the site's bar.
        const near = act[1] - room.nav;
        const left = 1 - (stays ? smooth(near * 0.6, near + 90, up) : smooth(0, GONE, up));
        [words.style.opacity, words.style.visibility] = [`${left}`, left ? "" : "hidden"];
        if (now - began > RUN_IN + 700) stage.classList.add("ran");
        // As the page opens, the phone's own screen goes dark and the answers run up it until they meet their questions.
        const run = still.matches ? 0 : (1 - clamp((now - began) / RUN_IN)) ** 4;
        sheet.style.transform = css(through(pose, run, up + H * run, wide ? 1400 : 900, [W, H], [pw - 2 * pad, ph - 2 * pad]));
        glass.draw(ms || run * (T.open + 900));
      },
      // Brighter as they come in, dark for a breath, and then all of it.
      lamp: () => 0.55 + 0.6 * smooth(T.gather, T.hush, ms) - 0.95 * smooth(T.hush, T.open - 20, ms) * +(ms < T.open) + (ms >= T.open ? 1.5 * Math.exp(-(ms - T.open) / 420) - 0.1 : 0),
      ring: () => (ms > T.open && ms < T.end ? [(ms - T.open) * 1.05, 1 - (ms - T.open) / (T.end - T.open)] : [0, 0]),
      busy: () => ms > T.gather && ms < T.end,
      stop() {
        stage.classList.remove("slim", "stacked", "ran", "crowded", "opening");
        pixels?.free();
        clearTimeout(reading);
        twin.clear();
        stage.removeEventListener("pointermove", point);
        stage.removeEventListener("pointerleave", leave);
      },
    };
  },
} satisfies Intro;
