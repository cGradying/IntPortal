// @ts-nocheck
// Dev only: records the app's own screens for the phone on the website's home page (spec 080 C7).
// It opens the browser demo (site/static/app) on its sample student, at Monday 11:42, walks to each
// screen, and writes what is on it as flat HTML: every box, line of text, icon and piece of pixel art at
// its measured place, in named parts, so a chapter can take one out. Run it after the demo changes.
//   PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/site-screens.mjs           writes site/src/lib/phone/screens.gen.*
//   … node scripts/site-screens.mjs --check [folder for the pictures]                compares them with the app, pixel by pixel
// CHROME is the browser's path; without it Playwright looks for the Chrome that is installed.
import http from "node:http";
import { gzipSync } from "node:zlib";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

const pw = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const chromium = (pw.default ?? pw).chromium;
const CHECK = process.argv.includes("--check");
const PICTURES = CHECK && process.argv[process.argv.indexOf("--check") + 1];
const ROOT = "site/static";
const OUT = "site/src/lib/phone/screens.gen";
/** Android's bars, over the app's top and bottom: the app leaves room for them, as on a phone. */
const [TOP, BOTTOM] = [24, 25];
const [W, H] = [390, 867 + BOTTOM];
/** The page ends behind the bar of the class that is on, so no slice of a row shows under it (phone/Screen.svelte). */
const END = 767;
/** How many of his own pixels LAR's canvas is wide (src/lib/lar/sprite.ts). */
const LAR = 106;
/** The largest share of pixels a recording may differ in, apart from the art that moves. */
const LIMIT = 0.01;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff" };
const server = await new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let f = join(ROOT, decodeURIComponent(q.url.split("?")[0]));
    if (f.endsWith("/")) f += "index.html";
    if (!existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "application/octet-stream" });
    createReadStream(f).pipe(r);
  });
  s.listen(0, "127.0.0.1", () => ok(s));
});
const at = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }) });

async function open() {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", colorScheme: "dark", hasTouch: true, isMobile: true });
  const page = await context.newPage();
  // The campus is drawn by WebGL, which forgets its picture once it is shown.
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      return get.call(this, kind, /webgl/.test(kind) ? { ...options, preserveDrawingBuffer: true } : options);
    };
  });
  await (await context.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: TOP, topMax: TOP, bottom: BOTTOM, bottomMax: BOTTOM } });
  await page.clock.install({ time: new Date("2026-11-16T11:42:00+08:00") });
  await page.goto(`${at}/app/`);
  await page.locator("nav.bar").waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.clock.runFor(4000);
  return page;
}
/** The app's own clock runs ahead; what it moves by CSS takes the time it takes. */
const settle = async (page, ms = 2000) => (await page.clock.runFor(ms), await page.waitForTimeout(700));
const tab = async (page, name) => (await page.getByRole("button", { name, exact: true }).last().click(), await settle(page));

/** What every screen has: the ground, the bar of the class that is on, the tabs. They stay where they are as it scrolls. */
const FIXED = { fade: ".topfade", now: ".glance", tabs: "nav.bar" };
const HEAD = (header) => Object.fromEntries([1, 2, 3].map((n) => [`head${n}`, `${header} > :nth-child(${n})`]));
const DUE = { due: ".due", due1: ".due li:nth-child(1)", due2: ".due li:nth-child(2)", due3: ".due li:nth-child(3)" };
const ROWS = Object.fromEntries([2, 3].flatMap((n) => [[`.due li:nth-child(${n}) strong`, `name${n}`], [`.due li:nth-child(${n}) small`, `when${n}`]]));
const TODAY = { ...HEAD(".screen > header"), hero: ".hero", ...DUE, day: ".day .head", ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`day${n}`, `.day li:nth-child(${n})`])) };
const LEFT = { ".count .plain": "left", ".hero > .bar > span": "bar" };

/** Every screen: how to get to it, its parts by their place in the app, and the pieces that change (`data-k`). */
const SCREENS = {
  today: { parts: TODAY, keys: LEFT, walk: async () => open() },
  schedule: {
    parts: {
      ...HEAD(".screen > header"), seg: ".seg", chips: ".days", hide: ".toggle",
      ...Object.fromEntries([1, 2, 3, 4].map((n) => [`class${n}`, `.swipe li:nth-child(${2 * n - 1})`])),
      ...Object.fromEntries([1, 2, 3].map((n) => [`free${n}`, `.swipe li:nth-child(${2 * n})`])),
    },
    walk: async () => {
      const page = await open();
      await tab(page, "Schedule");
      return page;
    },
  },
  // The message's two deadlines, added the way a student does it: pasted into Add.
  paste: {
    parts: TODAY,
    keys: ROWS,
    walk: async () => {
      const page = await open();
      for (const name of ["PETA 1", "Problem Set 2"]) {
        await page.getByRole("button", { name: `Mark ${name} done` }).click();
        await settle(page, 7000);
      }
      // What was ticked is last week's news, so the list opens clean.
      await page.evaluate(() => localStorage.removeItem("ip.doneWeek"));
      await tab(page, "Schedule");
      await tab(page, "Today");
      await page.locator("[data-due-add]").click();
      await settle(page, 1000);
      await page.getByLabel("What's due?").fill("Guys, reminders:\nCOMP 20073 Problem Set 2 due Thursday\nGEED 10053 PETA 1 due Nov 20");
      await settle(page);
      await page.locator(".bar .go").click();
      await settle(page, 8000);
      return page;
    },
  },
  game: {
    parts: { ...HEAD(".session > header"), segs: ".segs", hud: ".panel", lar: ".comp", pile: ".pile", card: ".slot", rates: ".rates" },
    keys: { ".hud .stamp": "mult", ".hud .track i": "meter", ".hud .track": "track", ".hud .clock": "ring", ".hud .to": "next", ".hud .score": "score", ".hud .heat": "heat", ".segs": "segs", ".comp .bub": "line", ".session > header .label": "count" },
    walk: async () => {
      const page = await open();
      await tab(page, "Study");
      await page.locator("button", { hasText: "due now" }).first().click();
      await settle(page, 1500);
      await page.getByText(/Review \d+ due/).click();
      await settle(page, 3000);
      return page;
    },
    // The other cards of the round, and the backs of all of them.
    more: async (page, take) => {
      for (let n = 0; n < 5; n++) {
        if (n) await take(`card${n}`, "card");
        await page.locator(".flipper").last().evaluate((el) => el.click());
        await settle(page, 1500);
        await take(`back${n}`, "card");
        if (!n) await take("rated", "rates");
        await page.getByRole("button", { name: /^Good/ }).click({ timeout: 5000 });
        await settle(page, 2500);
      }
    },
  },
  grades: {
    parts: { ...HEAD(".screen > header"), terms: ".terms", gpa: ".gpa", note: ".screen > .note", goals: ".goals", ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`row${n}`, `ol .row:nth-child(${n})`])) },
    keys: { ".reach": "need", ".inputs label:first-child input": "target" },
    walk: async () => {
      const page = await open();
      await tab(page, "Grades");
      await page.getByLabel("Target GPA").fill("1.5");
      await page.getByRole("button", { name: "Save" }).click();
      await settle(page);
      await page.evaluate(() => document.activeElement?.blur());
      await settle(page);
      return page;
    },
  },
};

/** Runs in the app: everything that moves by CSS stops at one moment, the same one for every screen. */
function freeze() {
  if (!document.querySelector("[data-still]")) document.head.insertAdjacentHTML("beforeend", "<style data-still>*,*::before,*::after{transition:none!important}.sway{animation:none!important}</style>");
  for (const a of document.getAnimations()) {
    const { iterations } = a.effect.getComputedTiming();
    if (iterations === Infinity) (a.pause(), (a.currentTime = /^aura/.test(a.animationName) ? 5200 : 0));
    else a.finish();
  }
}

/** Runs in the app: the page as flat parts. `spec`: the parts and the pieces that change, as selectors. */
function flatten({ parts, keys, W, H, LAR, only }) {
  const near = (v) => Math.round(v * 100) / 100;
  const px = (v) => `${near(v)}px`;
  const fine = (v) => Math.round(v * 1e4) / 1e4;
  const clear = (c) => c === "transparent" || /, 0\)$|\/ 0\)$/.test(c);
  const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const styles = [];
  const cls = (css) => {
    const text = Object.entries(css).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${k}:${v}`).join(";");
    let i = styles.indexOf(text);
    if (i < 0) i = styles.push(text) - 1;
    return `@${i}@`;
  };
  const place = (r, o) => `left:${px(r.x - o.x)};top:${px(r.y - o.y)};width:${px(r.w)};height:${px(r.h)}`;
  const names = Object.entries(parts);
  const marks = Object.entries(keys ?? {});
  const key = (el) => {
    const k = marks.find(([s]) => el.matches(s));
    return k ? ` data-k=${k[1]}` : "";
  };
  const out = [];
  /** How far down the words of a part go. */
  const ink = (el, r) => Math.max(0, ...[...el.querySelectorAll("*"), el].filter((e) => [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim())).map((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return range.getBoundingClientRect().bottom - r.y;
  }));
  const part = (id, el, r, html) => out.push({ id, x: near(r.x), y: near(r.y), w: near(r.w), h: near(r.h), ink: near(ink(el, r)), html });

  /** A box as it is before its own turn: the turn is recorded beside it. */
  const TURNS = ["transform", "translate", "rotate", "scale"];
  function straight(el, then) {
    const cs = getComputedStyle(el);
    // The study card's sides turn in 3D; the one that shows is recorded as it is read.
    const turns = Object.fromEntries(TURNS.map((t) => [t, cs[t]]).filter(([, v]) => v !== "none" && !v.startsWith("matrix3d")));
    const flat = !Object.keys(turns).length || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(turns.transform ?? "");
    const origin = cs.transformOrigin;
    const was = TURNS.map((t) => el.style[t]);
    const level = TURNS.every((t) => cs[t] === "none");
    if (!level) TURNS.forEach((t) => el.style.setProperty(t, "none", "important"));
    const done = then(el.getBoundingClientRect(), flat ? {} : { ...turns, "transform-origin": origin });
    if (!level) TURNS.forEach((t, i) => (el.style.removeProperty(t), was[i] && (el.style[t] = was[i])));
    return done;
  }

  /** What a box looks like, without what is in it. */
  function look(cs) {
    const css = {};
    if (!clear(cs.backgroundColor)) css["background-color"] = cs.backgroundColor;
    if (cs.backgroundImage !== "none") {
      css["background-image"] = cs.backgroundImage;
      if (cs.backgroundSize !== "auto") css["background-size"] = cs.backgroundSize;
      if (cs.backgroundPosition !== "0% 0%") css["background-position"] = cs.backgroundPosition;
    }
    if (cs.boxShadow !== "none") css["box-shadow"] = cs.boxShadow;
    for (const side of ["top", "right", "bottom", "left"])
      if (parseFloat(cs[`border-${side}-width`]) && cs[`border-${side}-style`] !== "none" && !clear(cs[`border-${side}-color`])) css[`border-${side}`] = `${cs[`border-${side}-width`]} ${cs[`border-${side}-style`]} ${cs[`border-${side}-color`]}`;
    if (css["border-top"] && ["right", "bottom", "left"].every((s) => css[`border-${s}`] === css["border-top"])) {
      css.border = css["border-top"];
      for (const s of ["top", "right", "bottom", "left"]) delete css[`border-${s}`];
    }
    if (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth)) css.outline = `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}`;
    const paints = Object.keys(css).length > 0;
    if (cs.borderRadius !== "0px") css["border-radius"] = cs.borderRadius;
    if (cs.clipPath !== "none") css["clip-path"] = cs.clipPath;
    if (cs.opacity !== "1") css.opacity = cs.opacity;
    if (cs.filter !== "none") css.filter = cs.filter;
    return { css, paints };
  }

  /** An svg as one path for each colour. */
  function drawing(svg, o) {
    const r = svg.getBoundingClientRect();
    const fills = new Map();
    let rest = "";
    for (const el of svg.querySelectorAll("rect, path, circle, line")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none") continue;
      const n = (k) => +el.getAttribute(k);
      if (cs.stroke !== "none") {
        const own = ["x", "y", "width", "height", "x1", "x2", "y1", "y2", "cx", "cy", "r", "d", "transform", "vector-effect"].filter((k) => el.hasAttribute(k)).map((k) => `${k}='${el.getAttribute(k)}'`);
        const dash = cs.strokeDasharray === "none" ? "" : ` stroke-dasharray='${cs.strokeDasharray.replace(/px/g, "")}' stroke-dashoffset='${parseFloat(cs.strokeDashoffset)}'`;
        rest += `<${el.tagName} ${own.join(" ")} fill='${cs.fill}' stroke='${cs.stroke}' stroke-width='${parseFloat(cs.strokeWidth)}'${dash}/>`;
        continue;
      }
      const d = el.tagName === "rect" ? { x: n("x"), y: n("y"), w: n("width"), h: n("height") } : el.getAttribute("d");
      fills.set(cs.fill, [...(fills.get(cs.fill) ?? []), d]);
    }
    const paths = [...fills].map(([fill, ds]) => {
      // Neighbours in a row become one bar.
      const bars = ds.filter((d) => typeof d === "object").sort((a, b) => a.y - b.y || a.x - b.x).reduce((all, d) => {
        const last = all.at(-1);
        if (last && last.y === d.y && last.h === d.h && last.x + last.w === d.x) last.w += d.w;
        else all.push({ ...d });
        return all;
      }, []);
      return `<path fill='${fill}' d='${ds.filter((d) => typeof d === "string").join("")}${bars.map((b) => `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}z`).join("")}'/>`;
    });
    const crisp = getComputedStyle(svg).shapeRendering === "crispedges" ? " shape-rendering='crispEdges'" : "";
    const fit = svg.getAttribute("preserveAspectRatio");
    return `<svg${key(svg)} style='${place({ x: r.x, y: r.y, w: r.width, h: r.height }, o)}' viewBox='${svg.getAttribute("viewBox")}'${crisp}${fit ? ` preserveAspectRatio='${fit}'` : ""}>${paths.join("")}${rest}</svg>`;
  }

  /** Pixel art at its own size, without what is empty round it. */
  function art(canvas, o) {
    const r = canvas.getBoundingClientRect();
    if (!canvas.width || !r.width) return "";
    const g = document.createElement("canvas");
    [g.width, g.height] = [canvas.width, canvas.height];
    const c = g.getContext("2d");
    c.drawImage(canvas, 0, 0);
    const { data } = c.getImageData(0, 0, g.width, g.height);
    let [x0, y0, x1, y1] = [g.width, g.height, 0, 0];
    for (let i = 3; i < data.length; i += 4)
      if (data[i]) {
        const [x, y] = [((i - 3) / 4) % g.width, Math.floor((i - 3) / 4 / g.width)];
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
      }
    if (x1 <= x0) return "";
    // Drawn larger than its own pixels: one of each is enough.
    const ink = new Uint32Array(data.buffer);
    const even = (k) => {
      for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (ink[y * g.width + x] !== ink[(y - (y % k)) * g.width + x - (x % k)]) return false;
      return true;
    };
    // LAR's hands and light sit between his pixels; he is recorded at his own size all the same.
    const k = canvas.closest(".lar") ? canvas.width / LAR : ([12, 8, 6, 4, 3, 2].find((k) => g.width % k === 0 && g.height % k === 0 && even(k)) ?? 1);
    [x0, y0, x1, y1] = [Math.floor(x0 / k), Math.floor(y0 / k), Math.ceil(x1 / k), Math.ceil(y1 / k)];
    const cut = document.createElement("canvas");
    [cut.width, cut.height] = [x1 - x0, y1 - y0];
    const to = cut.getContext("2d");
    // The middle of each of its pixels.
    const seen = to.createImageData(cut.width, cut.height);
    const px4 = new Uint32Array(seen.data.buffer);
    const mid = Math.floor(k / 2);
    for (let y = 0; y < cut.height; y++) for (let x = 0; x < cut.width; x++) px4[y * cut.width + x] = ink[((y + y0) * k + mid) * g.width + (x + x0) * k + mid];
    to.putImageData(seen, 0, 0);
    const [sx, sy] = [(r.width / g.width) * k, (r.height / g.height) * k];
    return `<img alt='' src='${cut.toDataURL("image/webp", 1)}' style='${place({ x: r.x + x0 * sx, y: r.y + y0 * sy, w: cut.width * sx, h: cut.height * sy }, o)}'/>`;
  }

  /** How the words of `el` are set. */
  function type(el, height, ink) {
    const cs = getComputedStyle(el);
    return cls({
      font: `${cs.fontWeight} ${fine(parseFloat(cs.fontSize))}px/${near(height)}px ${cs.fontFamily}`,
      color: ink ?? cs.color,
      "letter-spacing": cs.letterSpacing === "normal" ? undefined : `${fine(parseFloat(cs.letterSpacing))}px`,
      "font-variant-numeric": cs.fontVariantNumeric === "normal" ? undefined : cs.fontVariantNumeric,
    });
  }

  /** The words of a text node, or of an element that is only words, a piece for each line it is on; null for anything else. */
  function words(node) {
    if (node.nodeType === 1) {
      const cs = getComputedStyle(node);
      if (cs.display !== "inline" || cs.position !== "static" || look(cs).paints || /^(svg|IMG|CANVAS|INPUT)$/.test(node.tagName)) return null;
      const all = [...node.childNodes].map(words);
      return all.includes(null) ? null : all.flat();
    }
    if (node.nodeType !== 3) return [];
    const el = node.parentElement;
    const upper = getComputedStyle(el).textTransform === "uppercase";
    const range = document.createRange();
    const found = [];
    for (let i = 0; i < node.data.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      const c = node.data[i];
      if (!r || (!r.width && !/\S/.test(c))) continue;
      const last = found.at(-1);
      if (last && Math.abs(last.y - r.y) < r.height / 2) ((last.text += c), (last.right = r.right), (last.ink = /\S/.test(c) ? r.right : last.ink));
      else if (/\S/.test(c)) found.push({ el, text: c, x: r.x, y: r.y, right: r.right, ink: r.right, height: r.height });
    }
    return found.map((f) => ({ ...f, text: upper ? f.text.toUpperCase() : f.text }));
  }

  /** Lines of text at their places in the box `el`. In a middle or against a right edge they stay there, whatever font the visitor has. */
  function lines(el, pieces, o) {
    const rows = [];
    for (const f of pieces) {
      const last = rows.at(-1)?.at(-1);
      if (last && Math.abs(last.y + last.height / 2 - f.y - f.height / 2) < f.height / 2 && f.x > last.x) rows.at(-1).push(f);
      else rows.push([f]);
    }
    let cut = el;
    while (cut && !(getComputedStyle(cut).textOverflow === "ellipsis" && cut.scrollWidth > cut.clientWidth)) cut = getComputedStyle(cut).display.startsWith("inline") ? cut.parentElement : null;
    const box = cut?.getBoundingClientRect();
    return rows
      .map((row) => {
        const [first, last] = [row[0], row.at(-1)];
        const width = last.ink - first.x;
        const said = row.map((f, i) => {
          // The space between two pieces belongs to neither.
          const gap = i && f.x - row[i - 1].right > 1 && !/\s$/.test(row[i - 1].text) ? " " : "";
          const text = escape(gap + (f === last ? f.text.replace(/\s+$/, "") : f.text));
          return i ? `<u class='${type(f.el, f.height)}'${f.el === el ? "" : key(f.el)}>${text}</u>` : text;
        }).join("");
        const mark = key(el) || (row.length === 1 ? key(first.el) : "");
        if (box && last.ink > box.right + 0.5) return `<b class='${type(first.el, first.height)} cut' style='${place({ x: first.x, y: first.y, w: box.right - first.x, h: first.height }, o)}'${mark}>${said}</b>`;
        let room = el;
        while (room.parentElement && room.getBoundingClientRect().width < width + 8) room = room.parentElement;
        const b = room.getBoundingClientRect();
        const rs = getComputedStyle(room);
        const [left, right] = [first.x - b.x - parseFloat(rs.paddingLeft), b.right - parseFloat(rs.paddingRight) - last.ink];
        // What stands right after an icon goes with the icon.
        let after = false;
        for (let e = el; e !== room; e = e.parentElement) after ||= !!e.previousElementSibling && first.x - e.previousElementSibling.getBoundingClientRect().right < 14;
        const side = after ? "" : Math.abs(left - right) < 2 && getComputedStyle(el).textAlign === "center" ? "mid" : right < 2 && left > 8 ? "end" : "";
        const pad = side ? 30 : 0;
        const x = side ? `left:${px(first.x - pad - o.x)};width:${px(width + pad * (side === "mid" ? 2 : 1))}` : `left:${px(first.x - o.x)}`;
        return `<b class='${type(first.el, first.height)}${side && ` ${side}`}' style='${x};top:${px(first.y - o.y)}'${mark}>${said}</b>`;
      })
      .join("");
  }

  /** The two boxes CSS can draw in an element. */
  function pseudo(el, which, o) {
    const cs = getComputedStyle(el, which);
    if (cs.content === "none" || cs.display === "none") return "";
    const { css, paints } = look(cs);
    if (!paints) return "";
    if (!["absolute", "fixed"].includes(cs.position)) {
      const b = el.getBoundingClientRect();
      const [w, h] = [parseFloat(cs.width), parseFloat(cs.height)];
      // The only kind the app has: a mark in the middle of its own box.
      return `<i class='${cls(css)}' style='${place({ x: b.x + (b.width - w) / 2, y: b.y + (b.height - h) / 2, w, h }, o)}'></i>`;
    }
    let from = el;
    while (cs.position === "absolute" && getComputedStyle(from).position === "static" && from.parentElement) from = from.parentElement;
    const b = cs.position === "fixed" ? { x: 0, y: 0 } : from.getBoundingClientRect();
    const [bl, bt] = cs.position === "fixed" ? [0, 0] : [from.clientLeft, from.clientTop];
    for (const t of TURNS) if (cs[t] !== "none") css[t] = cs[t];
    if (TURNS.some((t) => css[t])) css["transform-origin"] = cs.transformOrigin;
    return `<i class='${cls(css)}' style='${place({ x: b.x + bl + parseFloat(cs.left), y: b.y + bt + parseFloat(cs.top), w: parseFloat(cs.width), h: parseFloat(cs.height) }, o)}'></i>`;
  }

  function walk(el, o) {
    if (el.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) return "";
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return "";
    // The side of the study card that is turned away, and the pile's back it was dealt with.
    if (el.matches(".side[aria-hidden=true], .cover, .fx")) return "";
    const own = names.find(([, s]) => el.matches(s));
    return straight(el, (r, turn) => {
      const box = { x: r.x, y: r.y, w: r.width, h: r.height };
      if (own && !Object.keys(turn).length) {
        const slot = out.push(null) - 1;
        const html = draw(el, cs, box, turn, box);
        const at = out.push(null) - 1;
        part(own[0], el, box, html);
        out[slot] = out.pop();
        out.splice(at, 1);
        return "";
      }
      return draw(el, cs, box, turn, o);
    });
  }

  function draw(el, cs, box, turn, o) {
    if (el.tagName === "svg") return drawing(el, o);
    if (el.tagName === "CANVAS") return art(el, o);
    const { css, paints } = look(cs);
    const kids = [...el.childNodes];
    const clips = cs.overflowX !== "visible" && cs.textOverflow !== "ellipsis" && el.querySelector("*") && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || cs.borderRadius !== "0px");
    if (clips) css.overflow = "hidden";
    const text = kids.some((k) => k.nodeType === 3 && k.data.trim());
    const alone = paints || clips || css.opacity || css["clip-path"] || css.filter || Object.keys(turn).length || (key(el) && !text);
    const [bl, bt] = ["left", "top"].map((s) => (css.border || css[`border-${s}`] ? parseFloat(cs[`border-${s}-width`]) : 0));
    const inner = alone ? { x: box.x + bl, y: box.y + bt } : o;
    /** What is in it, from the back to the front. */
    const stack = [];
    const lay = (html, z) => html && stack.push([parseInt(z) || 0, html]);
    lay(pseudo(el, "::before", inner), getComputedStyle(el, "::before").zIndex);
    if (el.tagName === "INPUT" && el.type !== "checkbox") {
      const ink = el.value ? cs.color : getComputedStyle(el, "::placeholder").color;
      const h = parseFloat(cs.fontSize) * 1.2;
      lay(`<b class='${type(el, h, ink)}' style='left:${px(box.x + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) - inner.x)};top:${px(box.y + (box.h - h) / 2 - inner.y)}'${key(el)}>${escape(el.value || el.placeholder)}</b>`);
    }
    let run = [];
    const say = () => (run.length && lay(lines(el, run, inner)), (run = []));
    for (const k of kids) {
      const said = words(k);
      if (said) {
        run.push(...said);
        continue;
      }
      say();
      lay(walk(k, inner), getComputedStyle(k).zIndex);
    }
    say();
    lay(pseudo(el, "::after", inner), getComputedStyle(el, "::after").zIndex);
    const html = stack.sort((a, b) => a[0] - b[0]).map((s) => s[1]).join("");
    if (!alone) return html;
    if (!paints && !html && !key(el)) return "";
    return `<i class='${cls({ ...css, ...turn })}' style='${place(box, o)}'${text || el.tagName === "INPUT" ? "" : key(el)}>${html}</i>`;
  }

  const shell = document.querySelector(".shell");
  walk(shell, { x: 0, y: 0 });
  const found = out.filter((p) => p && (!only || only.includes(p.id)));
  if (!only) {
    // What no part has is the ground: the dots and the pools of light.
    const pools = pseudo(shell, "::before", { x: 0, y: 0 }) + pseudo(shell, "::after", { x: 0, y: 0 });
    const { css } = look(getComputedStyle(shell));
    found.unshift({ id: "ground", x: 0, y: 0, w: W, h: H, html: `<i class='${cls(css)}' style='left:0;top:0;width:${W}px;height:${H}px'>${pools}</i>` });
  }
  return { parts: found, styles };
}

/** Android's own two bars, drawn: the time, Wi-Fi, signal and battery, and the line to swipe up from. */
const HOME = { id: "home", x: 0, y: H - BOTTOM, w: W, h: BOTTOM, fixed: true, html: "<i style='left:141px;top:12px;width:108px;height:4px;border-radius:2px;background:#f4ecd8'></i>" };
const STATUS = {
  id: "status", x: 0, y: 0, w: W, h: TOP, fixed: true,
  html: "<b class='clock' data-k=clock>11:42</b><svg style='left:314px;top:5px;width:48px;height:14px' viewBox='0 0 48 14'><path fill='#f4ecd8' d='M8 12.6.4 4.2a11.4 11.4 0 0 1 15.2 0zM19 12.4V1.6L30 12.4zM36.6 2.2h2V1h3v1.2h2a.8.8 0 0 1 .8.8v9a.8.8 0 0 1-.8.8h-7a.8.8 0 0 1-.8-.8V3a.8.8 0 0 1 .8-.8z' transform='rotate(0)'/></svg>",
};

const styles = [];
const share = ({ parts, styles: own }) => {
  const to = own.map((s) => (styles.includes(s) ? styles.indexOf(s) : styles.push(s) - 1));
  return parts.map((p) => ({ ...p, html: p.html.replace(/@(\d+)@/g, (_, i) => `r${to[i].toString(36)}`).replace(/src='(data[^']+)'/g, (_, d) => `src='${art.includes(d) ? art.indexOf(d) : art.push(d) - 1}'`) }));
};

/** The art, once each. */
const art = [];
const screens = {};
const shots = {};
for (const [id, s] of Object.entries(SCREENS)) {
  const page = await s.walk();
  page.on("pageerror", (e) => console.error(id, e.message));
  const parts = { ...FIXED, ...s.parts };
  const take = async (only) => {
    await page.evaluate(freeze);
    return share(await page.evaluate(flatten, { parts, keys: s.keys, W, H, LAR, only }));
  };
  const got = await take();
  for (const n of Object.keys(parts)) if (!got.some((p) => p.id === n) && n !== "head3") throw new Error(`${id}: the app has no ${n} (${parts[n]}) any more`);
  for (const p of got) if (p.id in FIXED || p.id === "ground") p.fixed = true;
  shots[id] = await page.screenshot();
  screens[id] = [...got, STATUS, HOME];
  await s.more?.(page, async (name, from) => {
    const [p] = await take([from]);
    screens[id].push({ ...p, id: name, spare: true });
  });
  await page.context().close();
}

// The campus's sky moves on while the message is pasted; one picture of it is enough.
const card = (id) => screens[id].find((p) => p.id === "hero");
Object.assign(card("paste"), card("today"));

// The fonts have their names once.
const FONTS = { ui: '-apple-system, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif', pixel: '"Pixelify Sans", ui-monospace, monospace' };
const css = `/* Made by scripts/site-screens.mjs from the app itself. Don't edit it. */
.rec i,.rec b,.rec svg,.rec img{position:absolute;display:block;box-sizing:border-box;margin:0;font-style:normal}
.rec b{white-space:pre}
.rec u{text-decoration:none}
.rec svg{overflow:visible}
.rec img{max-width:none;image-rendering:pixelated}
.rec .mid{text-align:center}
.rec .end{text-align:right}
.rec .cut{overflow:hidden;text-overflow:ellipsis}
.rec .clock{left:30px;top:3px;font:600 13px/18px ${FONTS.ui};color:#f4ecd8;font-variant-numeric:tabular-nums}
${styles.map((s, i) => `.rec .r${i.toString(36)}{${Object.values(FONTS).reduce((t, f) => t.replaceAll(f, f), s)}}`).join("\n")}
`;
const json = `${JSON.stringify({ art, screens }, null, 1)}\n`;
const size = (s) => (gzipSync(s, { level: 9 }).length / 1024).toFixed(1);

if (!CHECK) {
  mkdirSync("site/src/lib/phone", { recursive: true });
  writeFileSync(`${OUT}.json`, json);
  writeFileSync(`${OUT}.css`, css);
  console.log(`wrote ${Object.keys(screens).join(", ")}: ${size(json)} KB and ${size(css)} KB of styles, compressed; ${size(json + css)} KB in all`);
} else {
  const kept = [readFileSync(`${OUT}.json`, "utf8"), readFileSync(`${OUT}.css`, "utf8")];
  // The pixel art moves by itself, so it is never twice the same. Everything else has to be: words, places and styles, also of what isn't on show.
  if (JSON.stringify(JSON.parse(kept[0]).screens) !== JSON.stringify(screens) || kept[1] !== css) {
    console.error("The app has changed since this was recorded: record it again. (On a busy computer it can also be a screen caught a moment too early: try once more.)");
    process.exitCode = 1;
  }
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: "dark" });
  await page.goto(`${at}/app/`);
  const faces = await page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSFontFaceRule).map((r) => r.cssText.replaceAll("url(\"./", `url("${r.parentStyleSheet.href.replace(/[^/]+$/, "")}`)).join("\n"));
  await page.setContent(`<style>${faces}\nbody{margin:0;background:#000;-webkit-font-smoothing:antialiased}.rec,.page{position:absolute;inset:0;overflow:hidden}.page{bottom:${H - END}px}${kept[1]}</style><div class="rec"></div>`);
  const from = JSON.parse(kept[0]);
  let worst = 0;
  for (const [id, parts] of Object.entries(from.screens)) {
    const draw = (p) => `<div style="position:absolute;left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px">${p.html.replace(/src='(\d+)'/g, (_, i) => `src='${from.art[i]}'`)}</div>`;
    const seen = parts.filter((p) => !p.spare && !["status", "home"].includes(p.id));
    const one = (n) => draw(seen.find((p) => p.id === n));
    const html = `${one("ground")}<div class="page">${seen.filter((p) => !p.fixed).map(draw).join("")}</div>${["tabs", "fade", "now"].map(one).join("")}`;
    await page.evaluate((html) => (document.querySelector(".rec").innerHTML = html), html);
    await page.waitForTimeout(400);
    await page.evaluate(() => document.fonts.ready);
    const mine = await page.screenshot();
    const { share: part, picture } = await page.evaluate(
      async ([a, b]) => {
        // What moves by itself is never twice the same: the art doesn't count.
        const moves = [...document.querySelectorAll(".rec img")].map((i) => i.getBoundingClientRect());
        const read = async (s) => {
          const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
          const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
          c.drawImage(img, 0, 0);
          return c.getImageData(0, 0, img.width, img.height);
        };
        const [x, y] = [await read(a), await read(b)];
        const out = new ImageData(x.width, x.height);
        let n = 0;
        let all = 0;
        for (let i = 0; i < x.data.length; i += 4) {
          const d = Math.max(...[0, 1, 2].map((k) => Math.abs(x.data[i + k] - y.data[i + k])));
          const off = d > 24;
          const [px, py] = [((i / 4) % x.width) / 2, Math.floor(i / 4 / x.width) / 2];
          if (!moves.some((m) => px >= m.left && px < m.right && py >= m.top && py < m.bottom)) ((all += 1), (n += +off));
          out.data.set(off ? [255, 60, 60, 255] : [y.data[i] / 4, y.data[i + 1] / 4, y.data[i + 2] / 4, 255], i);
        }
        const c = document.createElement("canvas");
        [c.width, c.height] = [out.width, out.height];
        c.getContext("2d").putImageData(out, 0, 0);
        return { share: n / all, picture: c.toDataURL().split(",")[1] };
      },
      [mine.toString("base64"), shots[id].toString("base64")],
    );
    worst = Math.max(worst, part);
    console.log(`${id}: ${(part * 100).toFixed(2)}% of its pixels differ from the app`);
    if (PICTURES) {
      mkdirSync(PICTURES, { recursive: true });
      for (const [n, b] of [["app", shots[id]], ["recording", mine], ["difference", Buffer.from(picture, "base64")]]) writeFileSync(join(PICTURES, `${id}-${n}.png`), b);
    }
  }
  if (worst > LIMIT) process.exitCode = 1;
}
await browser.close();
server.close();
