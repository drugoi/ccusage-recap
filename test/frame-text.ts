import type { Frame } from "../src/frame.js";
export const frameText = (frame: Frame) =>
  frame.map((row) => row.map(([, glyph]) => glyph).join("")).join("\n");
