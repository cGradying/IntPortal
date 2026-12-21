// Every page's address, for search engines. check-build.mjs compares it with the pages built.
import { FEATURES } from "$lib/content/features";
import { SITE_URL } from "$lib/releases";

export const prerender = true;
const paths = ["/", ...["download", "features", "help", "changelog", "roadmap", "about", "privacy", "reel"].map((p) => `/${p}`), ...FEATURES.map((f) => `/features/${f.slug}`)];
export const GET = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${SITE_URL}${p}</loc></url>`).join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } },
  );
