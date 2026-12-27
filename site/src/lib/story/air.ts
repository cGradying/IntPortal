// What floats in the air of the scrolling story. The same few motes go with the phone all the way: the
// colour of the next chapter turns them, as it turns the tiles of the ground, into something that belongs to
// what it says. Embers of the portal, paper planes, scraps of the message, sparks, leaves. They drift at
// three depths and catch the light of the phone's screen. The far ones and the middle ones are behind the
// phone, the few near ones in front of its edge. None is ever over a word. No WebGL here, only small canvases.
import { RAMP } from "../ramp";
import { CHAPTERS, clamp, smooth } from "../story";
import { ART, type Look } from "./ground";

/** x, y, width, height in px from the stage's top left. */
export type Box = [x: number, y: number, w: number, h: number];
type Mote = { depth: number; x: number; y: number; vx: number; vy: number; a: number; b: number; on: number; front: boolean };

const CREAM = "#fff6dc";
const INK = "#1d0f21";

/** Each kind at three sizes, far to near, in one or more frames. `#` is its colour, `+` the darker second one. */
const EMBER = [
  [["#"]],
  [["#+", "+#"], ["+#", "#+"]],
  [
    [".++...", "+##++.", "+####+", ".+###+", "..+++."],
    ["......", ".++++.", "+####+", ".+##+.", "..++.."],
  ],
];
const PLANE = [
  [["#"]],
  [["##"]],
  [
    [
      "##...............",
      ".####............",
      ".#######.........",
      "..#########......",
      "..#############..",
      "...+++++#########",
      "...+###+++++.....",
      "....+##+.........",
      "....+++..........",
    ],
  ],
];
const SCRAP = [
  [["##"]],
  [["#####", "#+++#", "#####", "#...."]],
  [[".#########.", "###########", "##+++++++##", "###########", "##+++++####", "###########", ".#########.", "..##.......", "..#........"]],
];
const SPARK = [
  [["#"]],
  [[".#.", "###", ".#."], ["...", ".#.", "..."]],
  [
    ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
    [".......", "...#...", "...#...", ".#####.", "...#...", "...#...", "......."],
  ],
];
const LEAF = [
  [["#"]],
  [[".##", "##."], ["...", "###"], ["##.", ".##"]],
  [
    ["......##.", "...#####.", ".######+.", "#####++..", "###+++...", ".+++.....", "+........"],
    [".........", "......##.", "...####..", ".##+++...", "++.......", ".........", "........."],
    [".##......", ".#####...", ".+######.", "..++#####", "...+++###", ".....+++.", "........+"],
    ["....##...", "...####..", "...###+..", "...##++..", "...##+...", "....+....", "....+...."],
  ],
];
const KINDS: Record<string, string[][][]> = { today: EMBER, free: PLANE, paste: SCRAP, game: SPARK, grade: LEAF };

/** How far each depth goes with the page's scroll, with the phone as it crosses the stage, and how fast it drifts. */
const PUSH = [0.05, 0.12, 0.28];
const SWEEP = [0.12, 0.4, 1];
const PACE = [0.45, 1, 1.4];

const inside = (x: number, y: number, [bx, by, w, h]: Box, by2: number) => x > bx - by2 && x < bx + w + by2 && y > by - by2 && y < by + h + by2;

export function air(back: HTMLCanvasElement, front: HTMLCanvasElement) {
  const [behind, before] = [back, front].map((c) => c.getContext("2d"));
  if (!behind || !before) return null;
  let W = 0;
  let H = 0;
  let motes: Mote[] = [];
  let last = 0;
  let from: [number, number] | null = null;
  const mouse = { x: -999, y: -999, vx: 0, vy: 0, at: 0 };

  function sprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, one: string, two: string, tilt = 0, left = false) {
    const w = rows[0].length;
    const [gx, gy] = [Math.round(x / ART - w / 2), Math.round(y / ART - rows.length / 2)];
    for (const [r, row] of rows.entries())
      for (let c = 0; c < w; c++) {
        const cell = row[left ? w - 1 - c : c];
        if (cell === ".") continue;
        ctx.fillStyle = cell === "+" ? two : one;
        ctx.fillRect(gx + c, gy + r + Math.round((c - w / 2) * tilt), 1, 1);
      }
  }

  return {
    size(w: number, h: number) {
      [W, H] = [w, h];
      for (const c of [back, front]) {
        c.width = Math.ceil(w / ART);
        c.height = Math.ceil(h / ART);
        c.style.width = `${c.width * ART}px`;
        c.style.height = `${c.height * ART}px`;
      }
      const many = [clamp((w * h) / 34000, 12, 40), clamp((w * h) / 85000, 6, 15), w < 900 ? 3 : 5];
      motes = many.flatMap((n, depth) =>
        Array.from({ length: Math.round(n) }, () => ({ depth, x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, a: Math.random(), b: Math.random(), on: 0, front: false })),
      );
      from = null;
    },
    /** The mouse stirs what is near it. */
    stir(x: number, y: number, now: number) {
      const dt = Math.max(8, now - mouse.at);
      if (dt < 120) [mouse.vx, mouse.vy] = [((x - mouse.x) / dt) * 1000, ((y - mouse.y) / dt) * 1000];
      [mouse.x, mouse.y, mouse.at] = [x, y, now];
    },
    /** `screen`: the phone's screen, `lids`: the pieces in front of the near motes, `scrolled`: px since the last time. */
    draw(l: Look, screen: Box, lids: Box[], scrolled: number, now: number) {
      behind.clearRect(0, 0, back.width, back.height);
      before.clearRect(0, 0, front.width, front.height);
      if (l.still || (!l.from && !l.played[0])) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const [cx, cy] = l.phone;
      // How far the phone has gone since the last time; a new layout is not a move.
      const [mx, my] = from ? [cx - from[0], cy - from[1]] : [0, 0];
      from = [cx, cy];
      const ids = [l.from, Math.min(l.from + 1, CHAPTERS.length - 1)];
      // As they leave, the words go up a little.
      const [text, up] = [l.words[l.t > 0.5 ? 1 : 0], l.t > 0 && l.t < 0.5 ? 28 : 0];
      const words: Box = [text[0], text[1] - up, text[2], text[3] + up];
      const stirred = clamp(1 - (now - mouse.at) / 200);
      // Within this the near ones would be over the screen's own words.
      const core: Box = [screen[0] + screen[2] * 0.035, screen[1], screen[2] * 0.93, screen[3]];
      const ease = 1 - Math.exp(-dt / 0.6);

      for (const m of motes) {
        const [dx, dy] = [m.x - cx, m.y - cy];
        const far = Math.hypot(dx, dy) || 1;
        // The same turn as the ground's tiles take.
        const turn = 0.72 * (far / l.far) + 0.28 * m.a;
        const next = l.t > 0 && turn < l.t;
        const i = ids[+next];
        const id = CHAPTERS[i].id;
        const s = l.played[+next];
        const near = m.depth === 2;
        const [sway, bob] = [Math.sin(time * 0.6 + m.a * 40), Math.sin(time * 0.9 + m.b * 40)];
        let push = -PUSH[m.depth];
        let fx = 0;
        let fy = 0;

        // Where the air goes in this chapter, in px a second.
        if (id === "today") {
          // Off the phone's screen as it takes its place, then they settle.
          const out = 60 * (1 - smooth(0, 0.3, s));
          fx = (dx / far) * out + 9 * sway;
          fy = (dy / far) * out + 13 + 5 * bob;
        } else if (id === "free") {
          fx = near ? 58 + 14 * bob : 24 + 8 * sway;
          fy = near ? 26 * Math.sin(time * 0.35 + m.a * 40) : 5 * bob;
        } else if (id === "paste") {
          // On the wind from the message to the phone.
          const [wx, wy] = [cx - words[0] - words[2] / 2, cy - words[1] - words[3] / 2];
          const way = Math.hypot(wx, wy) || 1;
          fx = (wx / way) * 30 + 6 * sway;
          fy = (wy / way) * 30 + 12 * bob;
        } else if (id === "game") {
          // Out along the tunnel, faster with every right answer, and hit by each wave as it passes.
          const heat = l.run / 10;
          const hit = l.waves.some((r) => r < l.far && Math.abs(far - r) < 70) ? 420 : 0;
          fx = (dx / far) * (14 + 70 * heat + hit);
          fy = (dy / far) * (14 + 70 * heat + hit);
        } else {
          // Up the slope while the target moves, down to rest once it is reached.
          const calm = smooth(0.66, 0.9, s);
          fx = 26 * (1 - calm) + 14 * sway;
          fy = -15 * (1 - calm) + calm * 46 + 5 * bob;
          push += calm * (PUSH[m.depth] + 0.3);
        }

        const half = near ? 15 : 7;
        const plane = near && id === "free";
        if (near && !plane && m.front && id !== "game") {
          // The near ones keep to the phone's edge, a little in front of it and a little beside it.
          const side = Math.sign(m.x - core[0] - core[2] / 2) || 1;
          const edge = side < 0 ? core[0] - half : core[0] + core[2] + half;
          fx = (edge + side * ((W < 900 ? 8 : 26) * (1 + sway) - 2) - m.x) * 0.8;
          fy = fy * 1.2 + (id === "paste" ? -22 : 0);
        }
        if (m.depth && l.t < 0.5) {
          // Around the words, over or under them.
          const [wx, wy, ww, wh] = words;
          if (inside(m.x + m.vx * 0.8, m.y, words, 46)) fy = (m.y < wy + wh / 2 ? -1 : 1) * 60;
          if (inside(m.x, m.y, words, 20)) fx = (m.x < wx + ww / 2 ? -1 : 1) * 40;
        }
        // Two near ones keep apart.
        if (near) for (const o of motes) if (o !== m && o.depth === 2 && Math.abs(o.x - m.x) < 60 && Math.abs(o.y - m.y) < 110) fy += (m.y - o.y || m.a - o.a) < 0 ? -40 : 40;
        const stir = clamp(1 - Math.hypot(m.x - mouse.x, m.y - mouse.y) / 170) * stirred * PACE[m.depth];
        m.vx += (fx * PACE[m.depth] - m.vx) * ease + clamp(mouse.vx, -900, 900) * stir * dt * 2.4;
        m.vy += (fy * PACE[m.depth] - m.vy) * ease + clamp(mouse.vy, -900, 900) * stir * dt * 2.4;
        m.x += m.vx * dt + mx * SWEEP[m.depth];
        m.y += m.vy * dt + my * SWEEP[m.depth] + scrolled * push;

        // What leaves comes back in on the other side; sparks come out from behind the phone again.
        const gone = m.x < -30 || m.x > W + 30 || m.y < -30 || m.y > H + 30;
        const floor = H - (near ? 10 : 5) - m.b * 6;
        if (id === "grade" && m.y > floor) [m.y, m.vx, m.vy] = [floor, 0, 0];
        else if (gone) {
          if (id === "game") {
            const way = Math.random() * 2 * Math.PI;
            [m.x, m.y] = [cx + Math.cos(way) * screen[2] * 0.4, cy + Math.sin(way) * screen[3] * 0.4];
          } else if (m.x < -30 || m.x > W + 30) [m.x, m.y] = [m.x < 0 ? W + 28 : -28, Math.random() * H];
          else [m.x, m.y] = [near ? (Math.random() < 0.5 ? core[0] - 20 : core[0] + core[2] + 20) : Math.random() * W, m.y < 0 ? H + 28 : -28];
          m.on = 0;
        }

        // A near one goes in front of the phone or behind it, and changes only while it is clear of it.
        const over = inside(m.x, m.y, screen, 24 + half);
        if (near && !over) m.front = !plane && m.a < 0.8;
        if (near && plane) m.front = m.front && over;
        if (near && m.front && inside(m.x, m.y, core, half)) {
          const side = Math.sign(m.x - core[0] - core[2] / 2) || 1;
          const edge = side < 0 ? core[0] - half : core[0] + core[2] + half;
          // Pressed out over the edge; from the middle of the screen it would be a jump, so there it is behind.
          if (Math.abs(edge - m.x) < 40) m.x += (edge - m.x) * Math.min(1, dt * 12);
          else m.front = false;
        }

        // It grows out of a speck and shrinks back into one, and is gone before it reaches a word.
        const quiet = inside(m.x, m.y, words, near ? 40 : m.depth ? 22 : 8 + m.a * 30);
        const there = plane ? +(m.b < 0.7) : +(i > 0 || m.b < smooth(0.02, 0.2, s));
        m.on = clamp(m.on + (quiet ? -dt * 5 : (there - 0.5) * dt * 4));
        const size = m.on < 0.25 ? -1 : Math.min(m.depth, m.on < 0.55 ? 0 : m.on < 0.85 ? 1 : 2);
        if (size < 0) continue;

        const tones = CHAPTERS[i].tones;
        const frames = KINDS[id][size];
        const beat = id === "grade" ? (m.vy || m.vx ? time * 1.1 + m.a * 9 : m.a * 9) : id === "game" ? time * (0.8 + l.run * 0.12) + m.a * 9 : time * 0.9 + m.a * 9;
        const rows = frames[Math.floor(beat) % frames.length];
        // The nearer to the lamp, the lighter.
        const reach = ((m.x - cx - l.lamp[0]) ** 2 + (m.y - cy - l.lamp[1]) ** 2) / (screen[3] / 2) ** 2;
        const lit = l.lamp[2] / (1 + 1.7 * reach) > 0.3 + 0.3 * m.b;
        const flip = !m.front && l.waves.filter((r) => far < r).length % 2 === 1;
        const hot = next ? (l.t - turn) / 0.1 : 1;
        let one = [tones[lit ? 6 : 5], tones[lit ? 8 : 7], CREAM][size];
        let two = id === "free" ? tones[5] : tones[1];
        if (id === "today") [one, two] = [RAMP[Math.min(4, size + (lit ? 3 : 2))], RAMP[size + 1]];
        else if (id === "grade" && m.b > 0.5) [one, two] = [tones[size ? 0 : 1], tones[2]];
        else if (id === "grade") two = tones[5];
        // Under the veil it is inverted with the page, so it is drawn dark to come out light.
        else if (flip) [one, two] = [size ? INK : tones[1], tones[5]];
        if (hot < 1) one = RAMP[Math.floor((1 - hot) * 4.9)];
        sprite(m.front ? before : behind, rows, m.x, m.y, one, two, plane && size === 2 ? clamp(m.vy / 110, -0.35, 0.35) : 0, plane && m.vx < 0);
      }
      // The near ones pass behind the pieces of the phone, and nothing is over a word, not for one frame.
      const cut = (c: CanvasRenderingContext2D, [x, y, w, h]: Box, by: number) =>
        c.clearRect(Math.floor((x - by) / ART), Math.floor((y - by) / ART), Math.ceil((w + 2 * by) / ART) + 1, Math.ceil((h + 2 * by) / ART) + 1);
      cut(before, core, 0);
      for (const b of lids) cut(before, b, 9);
      for (const c of [behind, before]) cut(c, words, 6);
    },
  };
}
