// 051 C3: the built site calls no third party. Lists every absolute URL host in
// build/ and fails on any outside the allow list (GitHub for releases and source).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

// altstore.io and sidestore.io are link targets in the iPhone steps (060 C2), never loads.
// intportal.app is the site itself, named in full for link previews; schema.org is a name, never a load.
const ALLOW = new Set(["intportal.app", "schema.org", "github.com", "api.github.com", "www.w3.org", "svelte.dev", "altstore.io", "sidestore.io"]);
const files = [];
const walk = (d) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))));
walk(fileURLToPath(new URL("../build", import.meta.url)));
const bad = new Map();
// build/app is the app itself (spec 052): its code names the PUP hosts the phone app
// talks to, but the browser demo sends nothing (052 C7).
for (const f of files.filter((f) => /\.(html|js|css|json)$/.test(f) && !/[\\/]build[\\/]app[\\/]/.test(f))) {
  for (const m of readFileSync(f, "utf8").matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) {
    if (!ALLOW.has(m[1].toLowerCase())) bad.set(m[1], f);
  }
}
// Messenger and Facebook skip a preview image without a full address, or one that isn't there.
for (const f of files.filter((f) => f.endsWith(".html") && !/[\\/]build[\\/](app[\\/]|404\.html$)/.test(f))) {
  const img = readFileSync(f, "utf8").match(/property="og:image" content="https:\/\/intportal\.app(\/[^"]+)"/)?.[1];
  if (!img || !files.some((x) => x.replaceAll("\\", "/").endsWith(`/build${img}`))) bad.set("og:image without a full address or a file", f);
}
// Search engines: each page names its own address, and the sitemap lists exactly the pages built.
const listed = new Set([...readFileSync(new URL("../build/sitemap.xml", import.meta.url), "utf8").matchAll(/<loc>([^<]+)</g)].map((m) => m[1]));
for (const f of files.filter((f) => f.endsWith(".html") && !/[\\/]build[\\/](app[\\/]|404\.html$)/.test(f))) {
  const html = readFileSync(f, "utf8");
  if (html.includes('<meta name="robots" content="noindex"')) continue; // not for search engines, so not listed
  const url = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const own = "https://intportal.app" + f.replaceAll("\\", "/").split("/build").pop().replace(/(index)?\.html$/, "");
  if (url !== own) bad.set(`canonical is ${url}, not ${own},`, f);
  if (!listed.delete(own)) bad.set(`${own} missing from sitemap.xml`, f);
}
for (const url of listed) bad.set(`sitemap.xml lists ${url}, which isn't a page`, "build/");
// 057 C1: Three.js only in the hero's chunk, reached by a dynamic import(): no page's HTML preloads
// it and no other script imports it statically, so no other page loads it.
const chunks = files.filter((f) => /[\\/]_app[\\/]immutable[\\/].*\.js$/.test(f));
const three = chunks.filter((f) => readFileSync(f, "utf8").includes("isWebGLRenderer"));
for (const t of three) {
  const name = t.split(/[\\/]/).pop();
  for (const f of files.filter((f) => f !== t && /\.(html|js)$/.test(f))) {
    const text = readFileSync(f, "utf8");
    const named = text.includes(name);
    if (named && f.endsWith(".html")) bad.set(`three (${name}) preloaded`, f);
    else if (named && new RegExp(`(?:from|import)\\s*["'][^"']*${name.replace(/\./g, "\\.")}["']`).test(text)) bad.set(`three (${name}) imported statically`, f);
  }
}
if (three.length > 1) bad.set(`three in ${three.length} chunks`, three.join(", "));

// 058 C4: the search index stays small enough to fetch on weak data.
const idx = files.find((f) => /[\\/]build[\\/]search\.json$/.test(f));
if (!idx) bad.set("search.json missing", "build/");
else {
  const raw = readFileSync(idx);
  const gz = gzipSync(raw).length;
  if (raw.length > 48 * 1024 || gz > 16 * 1024) bad.set(`search.json is ${raw.length} B, ${gz} B gzip (max 48 KB, 16 KB)`, idx);
}

// 060 C22: the site's CSS (files, or inlined in pages) carries only Latin Pixelify. Its
// Cyrillic files are small enough to inline as data: URIs, so look for the range too.
for (const f of files.filter((f) => /\.(html|css)$/.test(f) && !/[\\/]build[\\/]app[\\/]/.test(f))) {
  if (/pixelify-sans-cyrillic|U\+0400-045F/i.test(readFileSync(f, "utf8"))) bad.set("Cyrillic Pixelify font", f);
}

if (bad.size) {
  for (const [what, f] of bad) console.error(`${what.includes(" ") ? what : `third-party host ${what}`} in ${f}`);
  process.exit(1);
}
console.log(`${files.length} files, no third-party hosts; three in ${three.length ? "the hero's chunk only" : "no chunk yet"}.`);
