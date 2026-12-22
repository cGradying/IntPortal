import { api } from "../api";

const OLD = "studyBest:";

/**
 * Moves bests from before the store kept them (066 C23) out of localStorage. It runs at launch, while the
 * student they belong to is still signed in: signing out clears what is left there.
 */
export async function moveOldBests(): Promise<void> {
  try {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(OLD))) {
      await api.studyBest(key.slice(OLD.length), Math.round(Number(localStorage.getItem(key))) || 0);
      localStorage.removeItem(key);
    }
  } catch {
    // Storage off, or the store busy: the next launch tries again.
  }
}

/** A deck's best score (or `all`'s) before `score`, which is kept when it beats it. */
export const bestFor = (deck: string, score = 0): Promise<number> => api.studyBest(deck, score).catch(() => 0);
