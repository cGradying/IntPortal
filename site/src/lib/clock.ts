/** 17.5 as "5:30 PM". */
export function clock(h: number): string {
  const m = Math.round(h * 60) % 1440;
  const hour = Math.floor(m / 60);
  return `${hour % 12 || 12}:${String(m % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
