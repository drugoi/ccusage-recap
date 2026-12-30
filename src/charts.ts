import type { ActiveReport } from "./report.js";
import { at, clamp, ease, type Screen } from "./frame.js";
import { months, short } from "./format.js";

// Charts animate with t in seconds. An infinite t draws the finished chart.
type Layout = Readonly<{ y: number; gap: number }>;
const volumeColors = ["volumeLow", "volumeMid", "volumeHigh", "volumePeak"] as const;

export const calendarCutoff = ({ json }: ActiveReport, t: number) =>
  Math.floor(json.data.length * clamp(t / 2.1));

function calendarLegend({ put }: Screen, y: number, partial: boolean) {
  const left = partial ? 5 : 11;
  put(left, y, "·", "dim");
  put(left + 2, y, "no record", "muted");
  volumeColors.forEach((color, i) => put(left + 16 + i, y, "▪", color));
  put(left + 21, y, "token volume", "muted");
  put(left + 38, y, "◆", "orange");
  put(left + 40, y, "longest streak", "muted");
  if (partial) {
    put(left + 59, y, "·", "future");
    put(left + 61, y, "future", "muted");
  }
}

export function calendarChart(screen: Screen, report: ActiveReport, t: number, layout: Layout) {
  const { put, mid } = screen;
  const { calendar } = report.insights;
  const { y: top, gap } = layout;
  const cutoff = calendarCutoff(report, t);
  const header = top + 1 + gap,
    first = header + 1 + gap;
  mid(top, "DAYS WITH RECORDED ACTIVITY", "text");
  "Mon Tue Wed Thu Fri Sat Sun".split(" ").forEach((name, r) => put(7, first + r, name, "muted"));
  calendar.forEach(({ week, weekday, monthStart, future, intensity, highlight }, i) => {
    const x = 13 + week,
      y = first + weekday;
    if (monthStart !== null) put(x, header, at(months, monthStart), "muted");
    if (future) put(x, y, "·", "future");
    else if (i >= cutoff || intensity === null) put(x, y, "·", i >= cutoff ? "track" : "dim");
    else if (highlight && t > 2.12) put(x, y, "◆", "orange");
    else put(x, y, "▪", at(volumeColors, intensity));
  });
  calendarLegend(screen, first + 7 + gap, calendar.length > report.json.data.length);
}

export function monthsChart(
  { put, bar }: Screen,
  { json, insights }: ActiveReport,
  t: number,
  { y: top, gap }: Layout,
) {
  put(7, top, "TOKENS BY MONTH", "text");
  put(56, top, "incl. cache", "muted");
  json.sums.forEach((v, i) => {
    const p = ease((t - i * 0.13) / 0.86),
      y = top + 1 + gap + i,
      isPeak = i === insights.top;
    put(7, y, at(months, i), p ? "text" : "dim");
    put(13, y, "·".repeat(43), "track");
    if (p && v) {
      bar(13, y, Math.max(0.13, (43 * p * v) / insights.max), isPeak ? "orange" : "mint");
      put(58, y, short(v * p).padStart(8), isPeak ? "orange" : "text");
    }
  });
}

type Ranking = ActiveReport["json"]["ranking"];
const agentColors = ["mint", "orange", "violet", "gold"] as const;

export function prepareAgentsChart({ json: { ranking } }: ActiveReport) {
  const start = ranking.reduce((x, [name]) => Math.max(x, 4 + name.length + 1), 20);
  const width = 64 - start;
  const max = at(ranking, 0)[1];
  const colors = new Map(
    ranking.map(([name], i) => [name, at(agentColors, i % agentColors.length)]),
  );
  return ({ put, bar }: Screen, leaders: Ranking, { y: top, gap }: Layout) => {
    leaders.forEach(([name, num], r) => {
      const y = top + r * (1 + gap);
      const c = colors.get(name);
      if (!c) throw Error("Unknown agent in ranking");
      put(4, y, name, c);
      put(start, y, "·".repeat(width), "track");
      bar(start, y, Math.max(0.15, (width * num) / max), c);
      put(66, y, String(num).padStart(3), "text");
    });
  };
}

export function agentsChart(
  screen: Screen,
  report: ActiveReport,
  leaders: Ranking,
  layout: Layout,
) {
  prepareAgentsChart(report)(screen, leaders, layout);
}
