import { api } from "../api";

const OLD = "studyBest:";

/**
 * A deck's best score (or `all`'s) before `score`, which is kept when it beats it. Bests from before the
 * store kept them (066 C23) sit in localStorage, and move over the first time this runs.
 */
export async function bestFor(deck: string, score = 0): Promise<number> {
  try {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(OLD))) {
      await api.studyBest(key.slice(OLD.length), Math.round(Number(localStorage.getItem(key))) || 0);
      localStorage.removeItem(key);
    }
    return await api.studyBest(deck, score);
  } catch {
    // Kept for this session only.
    return 0;
  }
}
