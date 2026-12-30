// Spec 080 C3: the group chat falls apart. Every bubble is drawn once more at the page's art pixel, and each of those
// pixels is a point: it stands where the bubble stood, comes loose, and flows into the phone's glass as fine dust, warming
// up in the portal's colours. Neighbours go together, so it moves like one cloth. Where a point is depends only on the
// clock, so it runs backwards too, and the graphics card works all of it out. Without WebGL the bubbles fade.
import { RAMP } from "../../ramp";
import { ART } from "../../story/ground";
import { T, WAIT, WAY } from "./clock";

/** A bubble as it is drawn: its box on the wall, its colour, its corners, and what stands in it. */
export type Drawn = {
  box: [x: number, y: number, w: number, h: number];
  fill: string;
  corners: number[];
  words: { text: string; font: string; colour: string; x: number; y: number; spacing: string }[];
  /** Its icon, in the 12 by 12 the app draws them in. */
  icon?: { x: number; y: number; size: number; paths: { d: string; colour: string }[] };
};
/** The pixels of all bubbles of one side: where on the wall, the colour, and where each bubble's begin; the last one is how many there are. */
export type Cells = { at: Float32Array; colour: Uint8Array; first: Uint32Array };

/** Draws them small and reads the pixels back. */
export function crumble(all: Drawn[], W: number, floor: number): Cells {
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.ceil(W / ART), Math.ceil(floor / ART)];
  const pen = c.getContext("2d", { willReadFrequently: true })!;
  pen.scale(1 / ART, 1 / ART);
  pen.textBaseline = "middle";
  for (const d of all) {
    pen.fillStyle = d.fill;
    pen.beginPath();
    pen.roundRect(...d.box, d.corners);
    pen.fill();
    for (const w of d.words) {
      [pen.font, pen.fillStyle] = [w.font, w.colour];
      if ("letterSpacing" in pen) pen.letterSpacing = w.spacing;
      pen.fillText(w.text, d.box[0] + w.x, d.box[1] + w.y);
    }
    if (!d.icon) continue;
    pen.save();
    pen.translate(d.box[0] + d.icon.x, d.box[1] + d.icon.y);
    pen.scale(d.icon.size / 12, d.icon.size / 12);
    for (const p of d.icon.paths) {
      pen.fillStyle = p.colour;
      pen.fill(new Path2D(p.d));
    }
    pen.restore();
  }
  const most = all.reduce((n, d) => n + Math.ceil(d.box[2] / ART + 1) * Math.ceil(d.box[3] / ART + 1), 0);
  const out: Cells = { at: new Float32Array(most * 2), colour: new Uint8Array(most * 3), first: new Uint32Array(all.length + 1) };
  let many = 0;
  all.forEach((d, i) => {
    out.first[i + 1] = many;
    const [x0, y0] = [Math.max(0, Math.floor(d.box[0] / ART)), Math.max(0, Math.floor(d.box[1] / ART))];
    const [w, h] = [Math.min(c.width - x0, Math.ceil(d.box[2] / ART)), Math.min(c.height - y0, Math.ceil(d.box[3] / ART))];
    if (w <= 0 || h <= 0) return;
    const { data } = pen.getImageData(x0, y0, w, h);
    for (let n = 0; n < w * h; n++) {
      if (data[n * 4 + 3] < 128) continue;
      out.at[many * 2] = (x0 + (n % w) + 0.5) * ART;
      out.at[many * 2 + 1] = (y0 + Math.floor(n / w) + 0.5) * ART;
      for (let k = 0; k < 3; k++) out.colour[many * 3 + k] = data[n * 4 + k];
      many++;
    }
    out.first[i + 1] = many;
  });
  return out;
}

const rgb = (h: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)).join()})`;
/** How many sparks fly out as it opens. */
const SPARKS = 900;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aHome;
layout(location = 1) in vec3 aColour;
layout(location = 2) in vec2 aWhen;
layout(location = 3) in vec4 aDice;
uniform float uT, uLag, uUp, uSpark, uFine;
uniform vec2 uStage, uMid, uHalf;
uniform vec3 uKeep;
out vec4 vColour;
const vec3 RAMP[6] = vec3[](${[...RAMP, "#fff6dc"].map(rgb).join()});
vec3 fire(float v) { float x = clamp(v, 0., 1.) * 4.999; int i = int(x); return mix(RAMP[i], RAMP[i + 1], fract(x)); }
/** With no glow it covers what is under it, with all of it, it only adds its light. */
void put(vec2 p, float size, vec3 colour, float alpha, float glow) {
  gl_Position = vec4(p.x / uStage.x * 2. - 1., 1. - p.y / uStage.y * 2., 0, 1);
  gl_PointSize = size * uFine;
  vColour = vec4(colour * alpha, alpha * (1. - glow));
}
/** A slow current: what is close together goes the same way, so the pixels move as one cloth and fold like it. */
vec2 current(vec2 p, float t) {
  vec2 a = vec2(sin(p.y * 1.9 + t * 0.7 + 1.3 * sin(p.x * 0.9 - t * 0.4)), sin(p.x * 1.7 - t * 0.6 + 1.2 * sin(p.y * 1.1 + t * 0.5)));
  vec2 q = p * 2.1 + a;
  return a + 0.42 * vec2(sin(q.y + t), sin(q.x * 1.1 - t * 1.2));
}
void main() {
  gl_Position = vec4(3, 3, 0, 1);
  gl_PointSize = 1.;
  if (uSpark > 0.5) {
    // Dust from the rim of the opening, out and slower and slower.
    float s = (uT - ${T.open}. - 160. * aDice.x) / (520. + 760. * aDice.y);
    if (s <= 0. || s >= 1.) return;
    float a = aDice.z * 6.2832, e = 1. - pow(1. - s, 2.6);
    vec2 dir = vec2(cos(a), sin(a));
    float reach = (0.35 + 1.5 * aDice.w * aDice.w) * uHalf.y;
    vec2 p = uMid + dir * (uHalf * vec2(1.02, 0.98) + reach * e);
    p += 34. * e * current(p / 300., uT / 1000.);
    put(p, mix(3., 1.2, e), fire(1. - s * 0.8), (1. - s) * (0.4 + 0.6 * aDice.w), 0.8);
    return;
  }
  float t = uT - uLag;
  float k = clamp((t - aWhen.y) / (${WAY[0]}. + ${WAY[1]}. * aDice.x), 0., 1.);
  if (uT < aWhen.x || k >= 1. || (uLag > 0. && k <= 0.)) return;
  vec2 home = aHome - vec2(0, uUp);
  // Out of its bubble slowly, and onto the glass at about its own height, where it melts into the light.
  vec2 d = home - uMid;
  vec2 onto = uMid + uHalf * vec2(0.8, 0.95) * d / (abs(d) + uHalf) * (1. - 0.55 * smoothstep(0.55, 1., k));
  vec2 loose = aDice.zw + aDice.yx - 1.;
  onto += uHalf * 0.28 * loose;
  vec2 p = mix(home, onto, k * k * mix(3. - 2. * k, k, 0.4));
  float free = smoothstep(0., 0.45, k) * (1. - 0.8 * smoothstep(0.5, 1., k));
  // The cloth, and how loosely it is woven: that closes the gaps the bubbles had between them.
  p += free * uHalf.y * (0.25 * current(p / (uHalf.y * 0.62), t / 1000.) + 0.085 * loose);
  // Nothing goes over LAR.
  float clear = smoothstep(uKeep.z, uKeep.z * 1.5, distance(p, uKeep.xy));
  // Its own art pixel to begin with, and fine dust on the way.
  float size = mix(${ART}., 1.3, smoothstep(0., 0.4, k));
  float hot = smoothstep(0.12, 0.9, k + 0.1 * (aDice.z - 0.5));
  vec3 lifted = aColour + vec3(0.16, 0.1, 0.2) * smoothstep(0., 0.2, k);
  vec3 colour = mix(lifted, fire(0.24 + 0.42 * hot), smoothstep(0.02, 0.4, hot));
  float alpha = mix(1., 0.6 + 0.3 * hot, smoothstep(0., 0.3, k)) * (1. - smoothstep(0.76, 1., k)) * mix(1., clear, smoothstep(0., 0.3, k));
  put(p, size, colour, alpha * (uLag > 0. ? 0.5 * exp(-uLag / 40.) : 1.), 0.85 * smoothstep(0.1, 0.5, hot));
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
in vec4 vColour;
out vec4 o;
void main() { o = vColour; }`;

export type Phone = { mid: [number, number]; half: [number, number]; /** Where LAR is, and how much room he takes; none of it when he is away. */ keep: [number, number, number] };

/** What a pixel throws once, 0 to 255 each, and how that spreads its waiting: most of them soon. */
const THROWS = Uint8Array.from({ length: 65536 * 4 }, () => Math.random() * 256);
const SOON = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 1.4);

/** `gone`: the browser has taken the graphics back. */
export function swarm(canvas: HTMLCanvasElement, gone: () => void) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const at = Object.fromEntries(["uT", "uLag", "uUp", "uSpark", "uFine", "uStage", "uMid", "uHalf", "uKeep"].map((n) => [n, gl.getUniformLocation(program, n)]));
  const [homes, colours, times, dice] = [0, 1, 2, 3].map(() => gl.createBuffer());
  const feed = (buffer: WebGLBuffer, place: number, data: Float32Array | Uint8Array, size: number, type: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, type, type === gl.UNSIGNED_BYTE, 0, 0);
  };
  let many = 0;
  let clean = true;
  let lost = false;
  const taken = () => {
    lost = true;
    gone();
  };
  canvas.addEventListener("webglcontextlost", taken, { once: true });

  return {
    size(W: number, H: number) {
      // Finer than the page's art, so that nothing jumps from one square to the next.
      const fine = Math.min(devicePixelRatio, 2);
      [canvas.width, canvas.height] = [Math.round(W * fine), Math.round(H * fine)];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.uStage, W, H);
      gl.uniform1f(at.uFine, fine);
      clean = true;
    },
    /** Takes the pixels that can be seen: of the questions beside the phone, of the answers behind its glass. `starts`: when each
     *  bubble comes apart; within one, the side nearest to the phone goes first. */
    load(sides: { cells: Cells; seen: (whose: number) => boolean | ((x: number, y: number) => boolean) }[], starts: number[], up: number, H: number, mid: [number, number]) {
      const most = sides.reduce((n, s) => n + s.cells.first.at(-1)!, 0);
      const [where, colour, when, chance] = [new Float32Array(most * 2), new Uint8Array(most * 3), new Float32Array(most * 2), new Uint8Array(Math.max(most, SPARKS) * 4)];
      for (let i = 0; i < chance.length; i += THROWS.length) chance.set(THROWS.subarray(0, Math.min(THROWS.length, chance.length - i)), i);
      let n = 0;
      for (const { cells, seen } of sides)
        for (let b = 0; b < starts.length; b++) {
          const shows = seen(b);
          if (!shows) continue;
          for (let i = cells.first[b]; i < cells.first[b + 1]; i++) {
            const [x, y] = [cells.at[i * 2], cells.at[i * 2 + 1] - up];
            if (y < -8 || y > H + 8 || (shows !== true && !shows(x, y))) continue;
            where[n * 2] = x;
            where[n * 2 + 1] = y + up;
            for (let k = 0; k < 3; k++) colour[n * 3 + k] = cells.colour[i * 3 + k];
            const near = Math.min(1, Math.hypot(x - mid[0], y - mid[1]) / 900);
            when[n * 2] = starts[b];
            const wave = 0.5 + 0.25 * (Math.sin(x / 47 + y / 90) + Math.sin(y / 61 - x / 130));
            when[n * 2 + 1] = starts[b] + 60 + WAIT * (0.4 * near + 0.35 * wave + 0.25 * SOON[chance[n * 4 + 1] ^ chance[n * 4 + 2]]);
            n++;
          }
        }
      many = n;
      feed(homes, 0, where, 2, gl.FLOAT);
      feed(colours, 1, colour, 3, gl.UNSIGNED_BYTE);
      feed(times, 2, when, 2, gl.FLOAT);
      feed(dice, 3, chance, 4, gl.UNSIGNED_BYTE);
    },
    draw(ms: number, up: number, { mid, half, keep }: Phone) {
      if (lost) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      clean = false;
      gl.uniform1f(at.uT, ms);
      gl.uniform1f(at.uUp, up);
      gl.uniform2f(at.uMid, ...mid);
      gl.uniform2f(at.uHalf, ...half);
      gl.uniform3f(at.uKeep, ...keep);
      gl.uniform1f(at.uSpark, 0);
      // What it leaves behind it first: fainter ones, a moment late.
      if (ms < T.open)
        for (const lag of [36, 24, 12, 0]) {
          gl.uniform1f(at.uLag, lag);
          gl.drawArrays(gl.POINTS, 0, many);
        }
      else {
        gl.uniform1f(at.uSpark, 1);
        gl.drawArrays(gl.POINTS, 0, Math.min(many, SPARKS));
      }
    },
    clear() {
      if (clean || lost) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      clean = true;
    },
    free() {
      canvas.removeEventListener("webglcontextlost", taken);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
