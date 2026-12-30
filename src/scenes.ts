import { summary } from "./final-card.js";
import type { ActiveReport } from "./report.js";
import { at, canvas, clamp, ease } from "./frame.js";
import type { Frame, Screen, Viewport } from "./frame.js";
import { agentsChart, calendarChart, calendarCutoff, monthsChart } from "./charts.js";
import { dayCount, captions, months, fmt, pct, label } from "./format.js";
const digits = [
  "75557",
  "13117",
  "71747",
  "71717",
  "55711",
  "74717",
  "74757",
  "71111",
  "75757",
  "75717",
];

type Draw = (screen: Screen, report: ActiveReport, t: number) => void;
interface Scene {
  readonly id: string;
  duration(report: ActiveReport): number;
  render(report: ActiveReport, progress: number, viewport: Viewport): Frame;
}
const intro: Draw = ({ put, mid, type }, report, t) => {
  const { year, days, total } = report.json;
  const { cache } = captions(report);
  Array.from(String(year)).forEach((v, i) =>
    Array.from(at(digits, Number(v))).forEach((bits, y) => {
      for (let x = 0; x < 3; x++)
        if (Number(bits) & (4 >> x)) {
          const u = t - i * 0.09 - y * 0.04 - x * 0.018;
          put(
            15 + 12 * i + 3 * x,
            5 + y,
            u < 0 ? "···" : u < 0.11 ? "░░░" : u < 0.19 ? "▓▓▓" : "███",
            u < 0.19 ? "text" : i === 3 ? "orange" : "mint",
          );
        }
    }),
  );
  mid(12, "Y O U R   Y E A R   I N   A I", "text");
  const p = ease((t - 0.45) / 1.65);
  mid(15, fmt(total * p) + " tokens", "orange");
  mid(17, dayCount(Math.round(days * p), true), "mint");
  type(20, cache, 1.85, "muted");
};
const rhythm: Draw = (screen, report, t) => {
  const { mid, type } = screen;
  const { streak } = report.json;
  const { timeline } = report.insights;
  calendarChart(screen, report, t, { y: 4, gap: 1 });
  if (t < 2.12)
    mid(18, dayCount(timeline[calendarCutoff(report, t) - 1]?.active ?? 0, true), "mint");
  else {
    mid(
      18,
      dayCount(Math.round(streak.days * ease((t - 2.12) / 0.48))).toUpperCase() + " IN A ROW",
      "orange",
    );
    type(20, label(streak.start) + " — " + label(streak.end), 2.38, "text");
  }
};
const evolution: Draw = (screen, report, t) => {
  const { type } = screen;
  const { recent } = report.insights;
  const { ratio } = captions(report);
  monthsChart(screen, report, t, { y: 4, gap: 1 });
  type(19, ratio, 2.1, "orange");

  if (recent)
    type(
      21,
      months[recent.from] +
        " + " +
        months[recent.to] +
        " accounted for " +
        pct(recent.share) +
        " of tokens",
      2.8,
      "text",
    );
};
const pageSize = 5;
const timelineSeconds = 3.12;
const pageSeconds = 1.5;
const pageCount = (count: number) => Math.ceil(count / pageSize);
const companions: Draw = (screen, report, t) => {
  const { mid, type } = screen;
  const { timeline } = report.insights;
  const { leader } = captions(report);
  const n = Math.min(timeline.length, Math.floor(timeline.length * clamp(t / timelineSeconds)) + 1);
  const current = at(timeline, n - 1);
  mid(4, "ACTIVE DAYS BY AGENT    /    THROUGH " + label(current.date), "text");
  // Advance pages only once the ranking has settled, including last-day arrivals.
  const pages = pageCount(current.leaders.length);
  const page = Math.max(0, Math.min(pages - 1, Math.floor((t - timelineSeconds) / pageSeconds)));
  if (pages > 1) mid(5, "PAGE " + (page + 1) + "/" + pages, "muted");
  const leaders = current.leaders.slice(page * pageSize, (page + 1) * pageSize);
  agentsChart(screen, report, leaders, { y: 7, gap: current.leaders.length > 4 ? 1 : 2 });
  mid(19, dayCount(current.multi) + " with more than one agent", "text");
  if (n === timeline.length) type(21, leader, timelineSeconds, "mint");
};
const personality: Draw = ({ put, mid, type }, report, t) => {
  const { title, personality } = report.json;
  const rocket = [
    "       /\\       ",
    "      /  \\      ",
    "     / /\\ \\     ",
    "    |  ()  |    ",
    "    |      |    ",
    "   /|      |\\   ",
    "  /_|______|_\\  ",
    "     /|  |\\     ",
  ];
  const rise = Math.round(9 * (1 - ease(t / 0.8)));
  for (let i = 0; i < 36; i++) {
    const x = (i * 31 + 1) % 73,
      y = 4 + ((i * 13 + Math.floor(t * (3 + (i % 4)))) % 18);
    if ((x < 28 || x > 46) && y < 16) put(x, y, i % 5 ? "·" : "+", i % 3 ? "track" : "dim");
  }
  rocket.forEach((s, i) => mid(4 + i + rise, s, i === 3 ? "mint" : "text"));
  for (let j = 0; j < 3; j++)
    if (12 + j + rise < 23)
      mid(
        12 + j + rise,
        at(["/██\\", " ▓▓ ", "  ░ "], j).replace("░", Math.floor(t * 10) % 2 ? "░" : " "),
        j ? "orange" : "gold",
      );
  if (t > 0.75) {
    mid(16, title.toUpperCase().split("").join(" "), "orange");
    type(18, personality.evidence, 1.05, "mint");
    type(20, personality.tagline, 2.35, "text");
  }
};
const definitions: readonly {
  id: string;
  heading: string;
  duration: number | ((report: ActiveReport) => number);
  draw: Draw;
}[] = [
  { id: "intro", heading: "YOUR YEAR IN AI", duration: 3.4, draw: intro },
  { id: "rhythm", heading: "YOUR RHYTHM", duration: 4.4, draw: rhythm },
  { id: "evolution", heading: "YOUR EVOLUTION", duration: 4.7, draw: evolution },
  {
    id: "companions",
    heading: "YOUR COMPANIONS",
    duration: (report) => 4.8 + (pageCount(report.json.ranking.length) - 1) * pageSeconds,
    draw: companions,
  },
  { id: "personality", heading: "YOUR PERSONALITY", duration: 3.8, draw: personality },
  { id: "summary", heading: "YEAR IN REVIEW", duration: 4.9, draw: summary },
];
export const scenes: readonly Scene[] = definitions.map(
  ({ id, heading, duration: seconds, draw }, index) => ({
    id,
    duration(report) {
      return typeof seconds === "number" ? seconds : seconds(report);
    },
    render(report, progress, viewport) {
      const fraction = clamp(progress);
      const duration = this.duration(report);
      const t = duration * fraction;
      const screen = canvas(viewport, t);
      const { put } = screen;
      const { width, height } = viewport;
      const count = definitions.length;
      const segment = Math.floor((width - 4) / count);
      // The final newline scrolls a 25-row terminal by one line.
      const header = id === "summary" ? 1 : 0;
      put(1, header, ">_", "orange");
      put(4, header, "ccusage-recap " + report.json.year, "text");
      put(width - 10 - heading.length, header, heading, "mint");
      put(
        width - 7,
        header,
        String(index + 1).padStart(2, "0") + "/" + String(count).padStart(2, "0"),
        "muted",
      );
      for (let i = 0; i < count; i++) {
        const size = segment - 1;
        put(2 + i * segment, header + 2, "─".repeat(size), "track");
        put(
          2 + i * segment,
          header + 2,
          "━".repeat(i < index ? size : i === index ? Math.ceil(size * fraction) : 0),
          i === index ? "orange" : "mint",
        );
      }
      put(1, height - 2, "─".repeat(width - 2), "track");
      put(1, height - 1, "LOCAL LOGS THROUGH " + report.json.end, "dim");
      if (fraction < 1) put(width - 25, height - 1, "SPACE pause   ← →   Q", "dim");
      draw(screen, report, t);
      if (index < count - 1 && duration - t < 0.18) screen.wipe(1 - (duration - t) / 0.18);
      return screen.frame;
    },
  }),
);
