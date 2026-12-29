// Spec 080 C7: the app's own screens, recorded by scripts/site-screens.mjs. Each is a list of parts at their
// places in the app, in its own px: a phone 390 wide and 892 tall.
import raw from "./screens.gen.json";
import "./screens.gen.css";

export type Part = { id: string; x: number; y: number; w: number; h: number; /** How far down its words go. */ ink?: number; html: string; /** It stays as the page scrolls. */ fixed?: boolean; /** Not on the screen at first. */ spare?: boolean };
export type ScreenId = keyof typeof raw.screens;

export const [WIDE, TALL] = [390, 892];
/** Where the page may be seen: under the status bar, over the bar of the class that is on. */
export const [CEILING, FLOOR] = [36, 743];

export const SCREENS = Object.fromEntries(
  Object.entries(raw.screens as Record<string, Part[]>).map(([id, parts]) => [id, parts.map((p) => ({ ...p, html: p.html.replace(/src='(\d+)'/g, (_, i) => `src='${raw.art[+i]}'`) }))]),
) as Record<ScreenId, Part[]>;

export const part = (screen: ScreenId, id: string) => SCREENS[screen].find((p) => p.id === id)!;
