import { dayCount, short, label, months, growthLabel } from "../format.js";
import type { Activity, ActivityFacts } from "../activity/index.js";

type Counts = Map<string, number>;

function leader(counts: Counts) {
  let name: string | undefined,
    max = 0;
  for (const [agent, n] of counts) {
    if (n > max) {
      name = agent;
      max = n;
    } else if (n === max) name = undefined;
  }
  return name;
}

function patterns({ data }: Activity) {
  const monthly = Array.from({ length: 12 }, () => new Map<string, number>());
  const halves = [new Map<string, number>(), new Map<string, number>()];
  const activeDaysByMonth = Array<number>(12).fill(0);
  const weekdayTokens = Array<number>(7).fill(0);
  const weekends = new Set<number>();
  let weekendDays = 0,
    gap = 0,
    run = 0,
    comeback = 0,
    previousGap = 0;
  for (const [i, d] of data.entries()) {
    if (!d.tokens) {
      gap++;
      run = 0;
      continue;
    }
    if (!run) previousGap = gap === i ? 0 : gap;
    gap = 0;
    if (++run === 7) comeback = Math.max(comeback, previousGap);
    const date = new Date(d.date);
    const month = date.getUTCMonth(),
      weekday = date.getUTCDay();
    activeDaysByMonth[month] = (activeDaysByMonth[month] ?? 0) + 1;
    weekdayTokens[weekday] = (weekdayTokens[weekday] ?? 0) + d.tokens;
    if (weekday === 0 || weekday === 6) {
      weekendDays++;
      weekends.add(weekday === 0 ? i - 1 : i);
    }
    for (const counts of [monthly[month], halves[month < 6 ? 0 : 1]]) {
      if (counts) for (const agent of d.agents) counts.set(agent, (counts.get(agent) ?? 0) + 1);
    }
  }
  const leaders = monthly.map(leader);
  const switches = leaders.filter(
    (name, i) => name && leaders[i - 1] && leaders[i - 1] !== name,
  ).length;
  const [early, late] = halves.map(leader);
  const friday = weekdayTokens[5] ?? 0;
  return {
    switches,
    halfYearLeaderChanged: !!early && !!late && early !== late,
    activeDaysByMonth,
    comeback,
    weekendDays,
    weekends: weekends.size,
    friday: weekdayTokens.every((n, i) => i === 5 || n < friday) ? friday : 0,
  };
}

function growth(sums: readonly number[], end: string) {
  const complete =
    Number(end.slice(5, 7)) - (new Date(Date.parse(end) + 86400000).getUTCDate() === 1 ? 0 : 1);
  const quarterEnd = complete - (complete % 3);
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
  const current = quarterEnd >= 6 ? sum(sums.slice(quarterEnd - 3, quarterEnd)) : 0;
  const previous = quarterEnd >= 6 ? sum(sums.slice(quarterEnd - 6, quarterEnd - 3)) : 0;
  let doubles = 0,
    rising = 0,
    maxDoubles = 0,
    maxRising = 0;
  for (const [i, n] of sums.entries()) {
    const last = sums[i - 1] ?? 0;
    doubles = last > 0 && n >= 2 * last ? doubles + 1 : 0;
    rising = last > 0 && n > last ? rising + 1 : 0;
    maxDoubles = Math.max(maxDoubles, doubles);
    maxRising = Math.max(maxRising, rising);
  }
  return {
    quarter: quarterEnd / 3,
    quarterRatio: previous ? current / previous : 0,
    maxDoubles,
    maxRising,
  };
}

export function awardFacts({ activity, streak, levels, cache, insights }: ActivityFacts) {
  const { multiplier, first, top, peakTokens: peak, recent } = insights;
  const { total, ranking, days, data, sums, end, multi, cacheShare } = activity;
  const middle = Math.floor(days / 2);
  const median = ((levels[middle] ?? 0) + (levels[Math.floor((days - 1) / 2)] ?? 0)) / 2;
  const topFiveShare = levels.slice(-5).reduce((a, b) => a + b, 0) / total;
  const billionTokenDays = levels.filter((n) => n > 1e9).length;
  const daysWithThreeAgents = data.filter((d) => d.agents.length >= 3).length;
  const regularAgents = ranking.filter(([, count]) => count >= 30).length;
  const leaderDays = ranking[0]?.[1] ?? 0;
  const finalShare = recent?.to === 11 ? recent.share : 0;
  const agents = ranking.length;
  const active = dayCount(days, true);
  const volume = short(total) + " tokens";
  const ratio =
    months[top] + " reached " + growthLabel(multiplier ?? 0) + "× the volume of " + months[first];
  const series =
    streak.days +
    " consecutive active days   /   " +
    label(streak.start) +
    " — " +
    label(streak.end);

  return {
    ...patterns(activity),
    ...growth(sums, end),
    days,
    total,
    streak,
    multiplier,
    cacheShare,
    cache,
    sums,
    multi,
    peak,
    median,
    topFiveShare,
    billionTokenDays,
    daysWithThreeAgents,
    regularAgents,
    leaderDays,
    finalShare,
    agents,
    active,
    volume,
    ratio,
    series,
  };
}
export type AwardFacts = ReturnType<typeof awardFacts>;
