// Spec 077 C17: the ground of the scrolling story. One fragment shader draws it for the whole stage
// at the portal's art pixel, in eight tones of the chapter's colour through the portal's own dither.
// Each chapter brings its own pattern: a GLSL function next to its pieces (story/*.svelte), named
// after the chapter, that says how light a point is. The phone's screen lights all of them the same
// way, and the phone's shadow falls on them. Without WebGL the stage has the flat colour.
import { RAMP } from "../ramp";
import { OWN } from "../story";

/** CSS px to a drawn one, the same as the portal's. */
export const ART = 3;

export type Look = {
  /** The chapter on show, how far the next one's tiles have turned, and how far both have played. */
  from: number;
  t: number;
  played: [number, number];
  /** The phone's middle in px from the stage's top left, and how far the tiles are from it at most. */
  phone: [number, number];
  far: number;
  /** Where the light on its screen comes from, in px from its middle, and how strong it is; which way it faces, in degrees. */
  lamp: [number, number, number];
  face: number;
  /** The words of both chapters: x, y, width, height in px. */
  words: [number[], number[]];
  /** The rims of the waves that invert the stage, in px from the phone's middle. */
  waves: number[];
  /** Right answers so far in the study game's run, 0 to 10. */
  run: number;
  /** Where the marked words of the pasted message are, in px from the phone's middle, and how far under it the list is. */
  spots: number[];
  /** A ring of light round the phone: its radius in px, and how strong it is. */
  ring: [number, number];
  list: number;
  /** The free hours on the phone, in px from its middle: each one's top and bottom at its left end, then at its right; and where those ends are. */
  bands: number[];
  edges: [number, number];
  still: boolean;
};

const rgb = (h: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)).join()})`;

/** `scenes`: every chapter's id, tones (see `Chapter`) and pattern. */
export const shader = (scenes: { id: string; tones: string[]; ground: string }[]) => `#version 300 es
precision highp float;
uniform vec2 uRes, uPhone, uHalf, uFace, uEdge, uSpot[4];
uniform vec3 uLamp;
uniform vec4 uWords[2], uBand[3];
uniform vec4 uWaves;
uniform vec2 uRing;
uniform vec2 uPlayed;
uniform float uTime, uT, uFar, uRun, uStill, uList;
uniform int uFrom;
out vec4 o;
const float PI = 3.14159265;
const float ART = ${ART}.;
const int N = ${scenes[0].tones.length};
const vec3 TONES[${scenes.length * scenes[0].tones.length}] = vec3[](${scenes.flatMap((s) => s.tones.map(rgb)).join()});
const vec3 RAMP[5] = vec3[](${RAMP.map(rgb).join()});
const float B[16] = float[](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
float bayer(vec2 c) { ivec2 i = ivec2(mod(c, 4.)); return B[i.y * 4 + i.x] / 16.; }
float chance(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x), mix(chance(i + vec2(0, 1)), chance(i + 1.), f.x), f.y);
}
/** 1 inside a box of half size h with a soft rim of w px. */
float box(vec2 p, vec2 h, float w) { vec2 q = abs(p) - h; return 1. - smoothstep(0., w, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); }

${scenes.map((s) => s.ground.trim()).join("\n\n")}

float pattern(int i, vec2 p, float s) {
${scenes.map((s, i) => `  if (i == ${i}) return ${s.id}(p, s);`).join("\n")}
  return 0.;
}

/** What the lamp adds at p, and the phone's shadow and the distance take away. On the page's own void the shadow is
 *  a soft one: it can only take the dots away, and a hard edge there would be a black box. */
float light(vec2 p, bool dark) {
  // It reaches furthest on the side the screen faces.
  vec2 q = p - uLamp.xy - vec2(uFace.x * uHalf.x * 1.5, 0);
  float r = dot(q, q) / (uHalf.y * uHalf.y);
  float v = uLamp.z * 3.1 / (1. + 1.7 * r) - 1.8 * smoothstep(0.45, 1.1, length(p) / uFar);
  // The shadow falls the other way, and a little down.
  vec2 off = vec2(-uFace.x * uHalf.x * 2.4, uHalf.y * 0.06);
  float shade = dark ? box(p - off * 0.6, uHalf * vec2(uFace.y, 1) * 0.72, uHalf.x * 1.25) : box(p - off, uHalf * vec2(uFace.y, 1) - 30., uHalf.x * 0.5);
  v -= (dark ? 2.4 * shade * shade : 3.6 * shade) * min(uLamp.z * 1.6, 1.);
  // Where the waves invert the stage, light is drawn as dark.
  bool flip = false;
  for (int i = 0; i < 4; i++) if (length(p) < uWaves[i]) flip = !flip;
  return flip ? -v : v;
}

/** Chapter i's colour at p, px from the phone's middle. The first chapter's own colour is the page's void. */
vec4 paint(int i, vec2 p, float s, vec4 words, float d) {
  float v = pattern(i, p, s);
  if (v < 3.) {
    // What is light already takes less of the lamp's, or it would burn out.
    v = min(v, 2.05) + light(p, i == 0);
    v = clamp(v > 1. ? 1. + (v - 1.) * 0.55 : v, -${OWN}., 2.99);
  }
  // Under the words it stays quiet, and never darker than the chapter's colour: inverted, that would be too light to read on.
  v = mix(v, max(v, 0.) * 0.28, box(p + uPhone - words.xy - words.zw / 2., words.zw / 2. + 12., uRes.x * 0.36));
  int tone = v >= 3. ? N - 1 : clamp(int(floor(v + ${OWN}. + d)), 0, N - 2);
  return i == 0 && tone == ${OWN} ? vec4(0) : vec4(TONES[i * N + tone], 1);
}

void main() {
  vec2 cell = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y));
  vec2 at = (cell + 0.5) * ART;
  vec2 p = at - uPhone;
  float d = bayer(cell);
  // The next chapter turns over a tile of the page's dots at a time, from the phone outwards.
  vec2 tile = floor(at / 15.);
  float turn = 0.72 * length(tile - uPhone / 15.) / (uFar / 15.) + 0.28 * bayer(tile);
  bool next = uStill < 0.5 && uT > 0. && turn < uT;
  o = paint(next ? uFrom + 1 : uFrom, p, next ? uPlayed.y : uPlayed.x, next ? uWords[1] : uWords[0], d);
  // Each tile burns through the portal's colours as it turns.
  float hot = (uT - turn) / 0.07;
  if (next && hot < 1.) o = vec4(RAMP[clamp(int((1. - hot) * 4.6 + d * 0.8), 0, 4)], 1);
  if (uStill > 0.5 && uT > 0.) {
    vec4 b = paint(uFrom + 1, p, 1., uWords[1], d);
    float k = smoothstep(0., 1., uT);
    o = mix(o, vec4(b.rgb, 1), k);
  }
  // The ring the portal sends out: it lights the page's own dots as it passes, and a little fire between them.
  if (uRing.y > 0.) {
    float past = (uRing.x - length(p)) / (190. * uRing.y + 30.);
    if (past > 0. && past < 1.) {
      vec2 dot_ = mod(vec2(cell.x, uRes.y - 1. - cell.y), 5.);
      float glow = (1. - past) * uRing.y;
      if (dot_.x < 1. && dot_.y < 1. ? glow > 0.08 : d < glow * glow * 0.75) o = vec4(RAMP[clamp(int((1. - past) * 4.4 * (0.45 + 0.55 * uRing.y) + d), 0, 4)], 1);
    }
  }
  // The rim of a wave. It thins out to a clean edge where there are words.
  vec4 text = uWords[uT > 0.5 ? 1 : 0];
  float calm = box(at - text.xy - text.zw / 2., text.zw / 2. + 8., 60.);
  for (int i = 0; i < 4; i++) {
    float r = uWaves[i];
    if (r > 0. && r < uFar && abs(length(p) - r) < (26. * d + 5.) * (1. - calm)) o = vec4(TONES[uFrom * N + N - 1], 1);
  }
}`;

export function ground(canvas: HTMLCanvasElement, scenes: Parameters<typeof shader>[0], lost: () => void) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }"],
    [gl.FRAGMENT_SHADER, shader(scenes)],
  ] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  canvas.addEventListener("webglcontextlost", lost, { once: true });
  const u = (name: string) => gl.getUniformLocation(program, name);
  const at = Object.fromEntries(["uRes", "uPhone", "uHalf", "uFace", "uLamp", "uSpot", "uList", "uBand", "uEdge", "uWords", "uWaves", "uRing", "uPlayed", "uTime", "uT", "uFar", "uRun", "uStill", "uFrom"].map((n) => [n, u(n)]));

  return {
    /** The stage's size and half the phone's, in px. */
    size(w: number, h: number, half: [number, number]) {
      canvas.width = Math.ceil(w / ART);
      canvas.height = Math.ceil(h / ART);
      canvas.style.width = `${canvas.width * ART}px`;
      canvas.style.height = `${canvas.height * ART}px`;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.uRes, canvas.width, canvas.height);
      gl.uniform2f(at.uHalf, ...half);
    },
    draw(l: Look, seconds: number) {
      gl.uniform1i(at.uFrom, l.from);
      gl.uniform1f(at.uT, l.t);
      gl.uniform2f(at.uPlayed, ...l.played);
      gl.uniform2f(at.uPhone, ...l.phone);
      gl.uniform1f(at.uFar, l.far);
      gl.uniform3f(at.uLamp, ...l.lamp);
      gl.uniform2f(at.uFace, Math.sin((l.face * Math.PI) / 180), Math.cos((l.face * Math.PI) / 180));
      gl.uniform4fv(at.uWords, l.words.flat());
      gl.uniform4f(at.uWaves, l.waves[0] ?? 0, l.waves[1] ?? 0, l.waves[2] ?? 0, l.waves[3] ?? 0);
      gl.uniform2f(at.uRing, ...l.ring);
      gl.uniform1f(at.uRun, l.run);
      gl.uniform2fv(at.uSpot, l.spots.length === 8 ? l.spots : new Float32Array(8));
      gl.uniform1f(at.uList, l.list);
      gl.uniform4fv(at.uBand, l.bands.length === 12 ? l.bands : new Float32Array(12));
      gl.uniform2f(at.uEdge, ...l.edges);
      gl.uniform1f(at.uTime, l.still ? 0 : seconds);
      gl.uniform1f(at.uStill, +l.still);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
