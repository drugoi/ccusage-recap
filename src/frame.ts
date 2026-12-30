export interface Viewport {
  readonly width: number;
  readonly height: number;
}
export const viewport: Viewport = { width: 76, height: 25 };
export type Frame = readonly (readonly Cell[])[];
export type Color =
  | "base"
  | "text"
  | "orange"
  | "mint"
  | "muted"
  | "dim"
  | "future"
  | "violet"
  | "track"
  | "volumeLow"
  | "volumeMid"
  | "volumeHigh"
  | "volumePeak"
  | "gold";
type Cell = readonly [color: Color, glyph: string];
const blank: Cell = ["base", " "];
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
export function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError("Missing display value at index " + index);
  return item;
}

export type Screen = ReturnType<typeof canvas>;
export function canvas({ width, height }: Viewport, t: number) {
  const a = Array.from({ length: height }, () => Array<Cell>(width).fill(blank));
  function put(x: number, y: number, s: string, c: Color = "text") {
    for (const ch of s) {
      if (a[y] && x >= 0 && x < width) a[y][x] = [c, ch];
      x++;
    }
  }
  const mid = (y: number, s: string, c: Color) => put(Math.floor((width - s.length) / 2), y, s, c);
  const type = (y: number, s: string, start: number, c: Color = "text") => {
    if (t >= start) {
      const i = Math.floor((t - start) * 48);
      put(Math.floor((width - s.length) / 2), y, s.slice(0, i) + (i < s.length ? "_" : ""), c);
    }
  };
  const bar = (x: number, y: number, n: number, c: Color) => {
    put(x, y, "█".repeat(Math.floor(n)), c);
    if (n % 1 >= 0.125) put(x + Math.floor(n), y, " ▏▎▍▌▋▊▉".charAt(Math.floor((n % 1) * 8)), c);
  };

  function wipe(fraction: number) {
    for (let y = 3; y < height - 2; y++)
      if ((y - 3) / (height - 5) < fraction) at(a, y).fill(blank);
  }
  return { put, mid, type, bar, wipe, frame: a };
}
export const wipeSeconds = 0.18;
