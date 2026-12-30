import { finalCard, scenes } from "./scenes.js";
import { at, type Frame, type Viewport } from "./frame.js";
import type { ActiveReport } from "./report.js";

export type Control = "pause" | "next" | "previous" | "quit";
export interface Display {
  viewport: Viewport;
  readonly rows: number;
  open(onControl: (control: Control) => void): () => void;
  draw(frame: Frame): void;
}

export function playback(report: ActiveReport, viewport: Viewport) {
  let index = 0,
    elapsed = 0,
    paused = false,
    done = false;
  function advance(seconds: number) {
    if (done || paused) return;
    elapsed += seconds;
    while (true) {
      const duration = at(scenes, index).duration(report);
      if (elapsed < duration) break;
      if (index === scenes.length - 1) {
        elapsed = duration;
        done = true;
        break;
      }
      elapsed -= duration;
      index++;
    }
  }
  function control(action: Control) {
    if (done) return;
    switch (action) {
      case "quit":
        done = true;
        break;
      case "pause":
        paused = !paused;
        break;
      case "next":
        index = (index + 1) % scenes.length;
        elapsed = 0;
        break;
      case "previous":
        index = Math.max(index - 1, 0);
        elapsed = 0;
        break;
    }
  }
  function frame() {
    const scene = at(scenes, index);
    return scene.render(report, elapsed / scene.duration(report), viewport);
  }
  return {
    advance,
    control,
    frame,
    get done() {
      return done;
    },
  };
}

function closing(report: ActiveReport, rows: number, compact: Frame): Frame {
  const card = finalCard(report);
  // Reserve one row for the trailing newline so the whole card stays visible.
  return rows > card.length ? card : compact;
}

export function play(report: ActiveReport, display: Display) {
  const player = playback(report, display.viewport);
  let previous = performance.now();
  let timer: NodeJS.Timeout | undefined;
  const close = display.open((action) => {
    player.control(action);
    previous = performance.now();
    if (player.done) stop();
  });
  function stop() {
    clearTimeout(timer);
    close();
  }
  function tick() {
    const now = performance.now();
    player.advance((now - previous) / 1000);
    previous = now;
    try {
      display.draw(player.done ? closing(report, display.rows, player.frame()) : player.frame());
    } catch (error) {
      stop();
      throw error;
    }
    if (player.done) stop();
    else timer = setTimeout(tick, 66);
  }
  tick();
}
