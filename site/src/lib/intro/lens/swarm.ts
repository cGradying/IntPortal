// Spec 080 C3: the group chat falls apart. Every bubble is drawn once more at the page's art pixel, and each of those
// pixels is a point: it stands where the bubble stood, comes loose, circles the phone, in front of it and behind, heats
// up in the portal's colours, and goes into the glass. Where a point is depends only on the clock, so it runs
// backwards too, and the graphics card works all of it out. Without WebGL there is no swarm, and the bubbles fade.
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
/** The pixels of all bubbles of one side: where on the wall, the colour, and whose they are. */
export type Cells = { at: Float32Array; colour: Uint8Array; of: Uint16Array; many: number };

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
  const out: Cells = { at: new Float32Array(most * 2), colour: new Uint8Array(most * 3), of: new Uint16Array(most), many: 0 };
  all.forEach((d, i) => {
    const [x0, y0] = [Math.max(0, Math.floor(d.box[0] / ART)), Math.max(0, Math.floor(d.box[1] / ART))];
    const [w, h] = [Math.min(c.width - x0, Math.ceil(d.box[2] / ART)), Math.min(c.height - y0, Math.ceil(d.box[3] / ART))];
    if (w <= 0 || h <= 0) return;
    const { data } = pen.getImageData(x0, y0, w, h);
    for (let n = 0; n < w * h; n++) {
      if (data[n * 4 + 3] < 128) continue;
      out.at.set([(x0 + (n % w) + 0.5) * ART, (y0 + Math.floor(n / w) + 0.5) * ART], out.many * 2);
      out.colour.set(data.subarray(n * 4, n * 4 + 3), out.many * 3);
      out.of[out.many++] = i;
    }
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
uniform float uT, uLag, uUp, uSpark;
uniform vec2 uStage, uMid, uHalf, uQuad[4];
out vec3 vColour;
const vec3 RAMP[6] = vec3[](${[...RAMP, "#fff6dc"].map(rgb).join()});
vec3 fire(float v) { float x = clamp(v, 0., 1.) * 4.999; int i = int(x); return mix(RAMP[i], RAMP[i + 1], fract(x)); }
/** On the phone, which is turned: inside all four of its sides. */
bool over(vec2 p) {
  for (int i = 0; i < 4; i++) {
    vec2 a = uQuad[i], b = uQuad[(i + 1) % 4];
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) < 0.) return false;
  }
  return true;
}
void put(vec2 p, float size) {
  // On the page's own pixels.
  vec2 at = (floor(p / ${ART}.) + 0.5) * ${ART}. / uStage;
  gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0, 1);
  gl_PointSize = size;
}
void main() {
  gl_Position = vec4(3, 3, 0, 1);
  gl_PointSize = 1.;
  vColour = aColour;
  if (uSpark > 0.5) {
    // Sparks from the rim of the opening, out and a little down.
    float s = (uT - ${T.open}. - 160. * aDice.x) / (420. + 760. * aDice.y);
    if (s <= 0. || s >= 1.) return;
    float a = aDice.z * 6.2832, e = 1. - pow(1. - s, 2.6);
    vec2 dir = vec2(cos(a), sin(a));
    float reach = (0.35 + 1.5 * aDice.w * aDice.w) * uHalf.y;
    put(uMid + dir * (uHalf * vec2(1.02, 0.98) + reach * e) + vec2(0, 90. * s * s), aDice.w > 0.7 && s < 0.5 ? 2. : 1.);
    vColour = fire(1. - s * 0.95);
    return;
  }
  float t = uT - uLag;
  float k = clamp((t - aWhen.y) / (${WAY[0]}. + ${WAY[1]}. * aDice.x), 0., 1.);
  if (uT < aWhen.x || k >= 1. || (uLag > 0. && k <= 0.)) return;
  vec2 home = aHome - vec2(0, uUp), d = home - uMid;
  float r0 = length(d), a0 = atan(d.y, d.x);
  // Out of its bubble and into a ring round the phone, faster and faster, and down into the glass.
  float ring = uHalf.y * (0.74 + 0.5 * aDice.y);
  float fall = smoothstep(0.5, 1., k);
  float r = mix(r0, ring, smoothstep(0.02, 0.6, k)) * (1. - fall * fall);
  float a = a0 + 1.5 * k * k + 4.6 * k * k * k * k;
  // The ring lies on its side: its lower half passes in front of the phone, its upper half behind.
  float lies = smoothstep(0.16, 0.5, k) * (1. - smoothstep(0.8, 1., k));
  vec2 p = vec2(cos(a), sin(a) * mix(1., 0.34, lies)) * r;
  float tip = -0.24 * lies;
  p = uMid + mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * p;
  float loose = sin(3.1416 * min(k * 1.4, 1.));
  p += loose * vec2(sin(aDice.z * 31. + t * 0.003), cos(aDice.w * 37. + t * 0.0026) - 0.8) * (10. + 22. * aDice.w);
  bool behind = sin(a) < -0.02 && lies > 0.25;
  if (behind && over(p)) return;
  put(p, !behind && k > 0.3 && aDice.w > 0.82 ? 2. : 1.);
  float hot = smoothstep(0.26, 0.92, k + 0.3 * (aDice.z - 0.5));
  vec3 lifted = aColour + vec3(0.16, 0.1, 0.2) * smoothstep(0., 0.2, k);
  vColour = mix(lifted, fire(hot), smoothstep(0.02, 0.2, hot));
  if (behind) vColour *= 0.62;
  if (uLag > 0.) vColour *= 0.5;
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vColour;
out vec4 o;
void main() { o = vec4(vColour, 1); }`;

export type Phone = { mid: [number, number]; half: [number, number]; quad: [number, number][] };

export function swarm(canvas: HTMLCanvasElement) {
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
  const at = Object.fromEntries(["uT", "uLag", "uUp", "uSpark", "uStage", "uMid", "uHalf", "uQuad"].map((n) => [n, gl.getUniformLocation(program, n)]));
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
  canvas.addEventListener("webglcontextlost", () => (lost = true), { once: true });

  return {
    size(W: number, H: number) {
      [canvas.width, canvas.height] = [Math.ceil(W / ART), Math.ceil(H / ART)];
      canvas.style.width = `${canvas.width * ART}px`;
      canvas.style.height = `${canvas.height * ART}px`;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.uStage, canvas.width * ART, canvas.height * ART);
      clean = true;
    },
    /** Takes the pixels that can be seen: of the questions beside the phone, of the answers behind its glass. `starts`: when each
     *  bubble comes apart; within one, the side nearest to the phone goes first. */
    load(sides: { cells: Cells; seen: (x: number, y: number, whose: number) => boolean }[], starts: number[], up: number, H: number, mid: [number, number]) {
      const most = sides.reduce((n, s) => n + s.cells.many, 0);
      const [where, colour, when, chance] = [new Float32Array(most * 2), new Uint8Array(most * 3), new Float32Array(most * 2), new Uint8Array(Math.max(most, SPARKS) * 4)];
      let n = 0;
      for (const { cells, seen } of sides)
        for (let i = 0; i < cells.many; i++) {
          const [x, y] = [cells.at[i * 2], cells.at[i * 2 + 1]];
          if (y - up < -8 || y - up > H + 8 || !seen(x, y - up, cells.of[i])) continue;
          where.set([x, y], n * 2);
          colour.set(cells.colour.subarray(i * 3, i * 3 + 3), n * 3);
          const near = Math.min(1, Math.hypot(x - mid[0], y - up - mid[1]) / 900);
          when.set([starts[cells.of[i]], starts[cells.of[i]] + 90 + WAIT * (0.3 * near + 0.7 * Math.random() ** 1.4)], n * 2);
          n++;
        }
      many = n;
      for (let i = 0; i < chance.length; i++) chance[i] = Math.random() * 256;
      feed(homes, 0, where, 2, gl.FLOAT);
      feed(colours, 1, colour, 3, gl.UNSIGNED_BYTE);
      feed(times, 2, when, 2, gl.FLOAT);
      feed(dice, 3, chance, 4, gl.UNSIGNED_BYTE);
      return n;
    },
    draw(ms: number, up: number, { mid, half, quad }: Phone) {
      if (lost) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      clean = false;
      gl.uniform1f(at.uT, ms);
      gl.uniform1f(at.uUp, up);
      gl.uniform2f(at.uMid, ...mid);
      gl.uniform2f(at.uHalf, ...half);
      gl.uniform2fv(at.uQuad, quad.flat());
      gl.uniform1f(at.uSpark, 0);
      // What it leaves behind it first: two fainter ones, a moment late.
      if (ms < T.open)
        for (const lag of [44, 22, 0]) {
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
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
