import type { ActiveReport } from "./report.js";
import { canvas, viewport, type Frame, type Screen } from "./frame.js";
import { agentsChart, calendarChart, monthsChart } from "./charts.js";
import { captions, dayCount } from "./format.js";

const nameplate = ({ json: { year, title } }: ActiveReport) =>
  year + "    /    " + title.toUpperCase();
const command = ({ json }: ActiveReport) => "$ npx ccusage-recap --year " + json.year;

function factRows(
  { put }: Screen,
  report: ActiveReport,
  t: number,
  y: number,
  facts = captions(report).facts,
) {
  const [lead] = report.json.ranking;
  facts.forEach(([key, v], i) => {
    if (t > 0.1 * i) {
      put(5, y + i, key, "muted");
      const value =
        lead && key === "Top agent" && v.length > 65 - key.length
          ? lead[0] + " " + lead[1] + "/" + dayCount(report.json.days)
          : v;
      put(71 - value.length, y + i, value, i === 3 ? "orange" : "text");
    }
  });
}

function weeklyTokens({ put, mid }: Screen, { insights }: ActiveReport, y: number) {
  const max = Math.max(...insights.weeks);
  mid(y, "WEEKLY TOKENS", "muted");
  insights.weeks.forEach((s, i) => {
    if (s)
      put(
        11 + i,
        y + 1,
        "▁▂▃▄▅▆▇█".charAt(Math.min(7, Math.floor(Math.sqrt(s / max) * 7))),
        s === max ? "orange" : "mint",
      );
  });
}

function achievementRows({ put, mid }: Screen, { json }: ActiveReport, t: number, y: number) {
  mid(y, "ACHIEVEMENTS UNLOCKED", "muted");
  json.highlights.forEach((name, i) => {
    const award = json.achievements.find((a) => a.name === name);
    if (!award || t < 1.15 + i * 0.3) return;
    put(3, y + 1 + i, name, "mint");
    put(73 - award.evidence.length, y + 1 + i, award.evidence, "text");
  });
}

export function summary(screen: Screen, report: ActiveReport, t: number) {
  screen.mid(5, nameplate(report), "orange");
  factRows(screen, report, t, 8);
  if (t > 0.78) weeklyTokens(screen, report, 16);
  if (!report.json.highlights.length) screen.type(20, command(report), 1.1, "text");
  else if (t > 1) achievementRows(screen, report, t, 19);
}

interface Section {
  height: number;
  draw(screen: Screen, y: number): void;
}

export function finalCard(report: ActiveReport, rows: number): Frame {
  const { year, end, ranking, highlights } = report.json;
  const { width } = viewport;
  const header = 3,
    footer = 2;
  const { facts: values } = captions(report);
  const facts: Section = {
    height: values.length,
    draw: (s, y) => factRows(s, report, Infinity, y, values),
  };
  const weekly: Section = { height: 2, draw: (s, y) => weeklyTokens(s, report, y) };
  const closing: Section = {
    height: 1 + highlights.length,
    draw(s, y) {
      if (highlights.length) achievementRows(s, report, Infinity, y);
      else s.mid(y, command(report), "text");
    },
  };
  const calendar: Section = {
    height: 10,
    draw: (s, y) => calendarChart(s, report, Infinity, { y, gap: 0 }),
  };
  const agents: Section = {
    height: 1 + ranking.length,
    draw(s, y) {
      s.mid(y, "ACTIVE DAYS BY AGENT", "text");
      agentsChart(s, report, ranking, { y: y + 1, gap: 0 });
    },
  };
  const monthly: Section = {
    height: 13,
    draw: (s, y) => monthsChart(s, report, Infinity, { y, gap: 0 }),
  };

  // One blank row before each section, one terminal row for the final newline.
  const cost = (section: Section) => section.height + 1;
  let height = header + footer + cost(facts) + cost(weekly) + cost(closing);
  const selected = new Set<Section>();
  for (const section of [calendar, agents, monthly]) {
    if (height + cost(section) >= rows) break;
    selected.add(section);
    height += cost(section);
  }
  const charts = [calendar, monthly, agents].filter((section) => selected.has(section));
  const sections = [facts, weekly, ...charts, closing];
  const extra = Math.min(rows - 1 - height, sections.length);
  const screen = canvas({ width, height: height + extra }, Infinity);
  const { put, mid } = screen;
  const title = "YEAR IN REVIEW";
  put(1, 0, ">_", "orange");
  put(4, 0, "ccusage-recap " + year, "text");
  put(width - 1 - title.length, 0, title, "mint");
  mid(2, nameplate(report), "orange");
  let y = header;
  for (const [i, section] of sections.entries()) {
    y += i >= sections.length - extra ? 2 : 1;
    section.draw(screen, y);
    y += section.height;
  }
  put(1, y, "─".repeat(width - 2), "track");
  put(1, y + 1, "LOCAL LOGS THROUGH " + end, "dim");
  return screen.frame;
}
