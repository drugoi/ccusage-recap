import { emitKeypressEvents, type Key } from "node:readline";
import { type Color, viewport, type Frame } from "./frame.js";
import type { Display } from "./playback.js";

const input = process.stdin,
  out = process.stdout;
function fits() {
  return out.columns >= viewport.width && out.rows >= viewport.height;
}
export function canAnimate() {
  return (
    input.isTTY &&
    out.isTTY &&
    fits() &&
    process.env.CI === undefined &&
    process.env.TERM !== "dumb" &&
    process.env.NO_COLOR === undefined &&
    process.env.NO_MOTION === undefined
  );
}
function foreground(hex: string) {
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return "\x1b[38;2;" + rgb.join(";") + "m";
}
const colors: Record<Color, string> = {
  base: foreground("afbcd1"),
  text: "\x1b[39m", // Use the terminal’s foreground on both light and dark themes.
  orange: foreground("ff995f"),
  mint: foreground("6ce8c0"),
  muted: foreground("889abb"),
  future: "\x1b[2m" + foreground("637491"),
  dim: foreground("637491"),
  violet: foreground("b39aff"),
  track: foreground("35435b"),
  volumeLow: foreground("829da6"),
  volumeMid: foreground("4598bd"),
  volumeHigh: foreground("10afa1"),
  volumePeak: foreground("28d482"),
  gold: foreground("ffce81"),
};
function draw(frame: Frame) {
  let color: Color | undefined;
  const lines = frame.map((row) =>
    row
      .map(([c, glyph]) => {
        if (color === c) return glyph;
        const reset = color === "future" ? "\x1b[22m" : "";
        color = c;
        return reset + colors[c] + glyph;
      })
      .join(""),
  );
  // Clear any scene rows below a short final card before returning to the shell.
  if (frame.length < viewport.height) lines[lines.length - 1] += "\x1b[J";
  out.write("\x1b[" + (viewport.height - 1) + "A\r" + lines.join("\r\n"));
}
export const terminal: Display = {
  viewport,
  get rows() {
    return out.rows;
  },
  draw,
  open(control) {
    const quit = () => control("quit");
    const resize = () => {
      if (!fits()) quit();
    };
    const keypress = (_: string, key: Key) => {
      if (key.name === "q" || key.name === "escape" || (key.ctrl && key.name === "c")) quit();
      else if (key.name === "space") control("pause");
      else if (key.name === "right") control("next");
      else if (key.name === "left") control("previous");
    };
    const raw = input.isRaw;
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.on("keypress", keypress);
    out.on("resize", resize);
    const interruptions = ["SIGTERM", "SIGINT", "SIGHUP"] as const;
    for (const signal of interruptions) process.on(signal, quit);
    out.write("\x1b[?25l" + "\n".repeat(viewport.height - 1));
    return () => {
      input.off("keypress", keypress);
      out.off("resize", resize);
      for (const signal of interruptions) process.off(signal, quit);
      input.setRawMode(raw);
      input.pause();
      out.write("\x1b[0m\x1b[?25h\n");
    };
  },
};

export function showScan() {
  const progress = process.stderr;
  if (!progress.isTTY) return;
  const spinner = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
  let frame = 0;
  let timer = setTimeout(tick, 300);
  function tick() {
    if (!fits()) return clear();
    progress.write("\r" + spinner[frame++ % spinner.length] + " Scanning local usage logs…");
    timer = setTimeout(tick, 90);
  }
  function clear() {
    clearTimeout(timer);
    if (frame) progress.write("\r\x1b[2K");
    frame = 0;
  }
  return clear;
}
