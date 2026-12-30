import type { ActiveReport } from "./report.js";
import { prepareAgentsChart } from "./charts.js";
import { captions, dayCount, label } from "./format.js";
import { at, wipeSeconds, type Screen } from "./frame.js";

const pageSize = 5;
const revealMs = 3120;
const pageMs = 1500;

function prepare(report: ActiveReport) {
  const { timeline } = report.insights;
  const { ranking } = report.json;
  const { leader } = captions(report);
  const drawRanking = prepareAgentsChart(report);
  const pages = Array.from({ length: Math.ceil(ranking.length / pageSize) }, (_, i) =>
    ranking.slice(i * pageSize, (i + 1) * pageSize),
  );
  return {
    duration: (revealMs + pages.length * pageMs + wipeSeconds * 1000) / 1000,
    draw(screen: Screen, t: number) {
      // Round away floating-point noise from converting normalized progress back to time.
      const ms = Math.round(t * 1e6) / 1000;
      const settled = ms >= revealMs;
      const day = at(timeline, Math.floor((timeline.length - 1) * Math.min(ms / revealMs, 1)));
      const page = settled ? Math.min(pages.length - 1, Math.floor((ms - revealMs) / pageMs)) : 0;
      const visible = settled ? at(pages, page) : day.leaders.slice(0, pageSize);
      const count = settled ? pages.length : Math.ceil(day.leaders.length / pageSize);
      screen.mid(4, "ACTIVE DAYS BY AGENT    /    THROUGH " + label(day.date), "text");
      if (count > 1) screen.mid(5, "PAGE " + (page + 1) + "/" + count, "muted");
      drawRanking(screen, visible, { y: 7, gap: day.leaders.length > 4 ? 1 : 2 });
      screen.mid(19, dayCount(day.multi) + " with more than one agent", "text");
      if (settled) screen.type(21, leader, revealMs / 1000, "mint");
    },
  };
}

const schedules = new WeakMap<ActiveReport, ReturnType<typeof prepare>>();
export function companions(report: ActiveReport) {
  let schedule = schedules.get(report);
  if (!schedule) {
    schedule = prepare(report);
    schedules.set(report, schedule);
  }
  return schedule;
}
