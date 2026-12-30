import { dayCount, fmt, short, label, pct, months, growthLabel } from "./format.js";
import type { Activity, ActivityFacts } from "./activity/index.js";

export type Award = Readonly<{ name: string; evidence: string; tagline: string }>;
export type Awards = Readonly<{
  title: string;
  personality: Award;
  achievements: readonly Award[];
  highlights: readonly string[];
}>;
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
  const activeMonths = Array<number>(12).fill(0);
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
    activeMonths[month] = (activeMonths[month] ?? 0) + 1;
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
    changed: !!early && !!late && early !== late,
    activeMonths,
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

export function awards({ activity, streak, levels, cache, insights }: ActivityFacts): Awards {
  const { multiplier, first, top, peakTokens: peak, recent } = insights;
  const { total, ranking, days, data, sums, end, multi, cacheShare } = activity;
  const { switches, changed, activeMonths, comeback, weekendDays, weekends, friday } =
    patterns(activity);
  const { quarter, quarterRatio, maxDoubles, maxRising } = growth(sums, end);
  const middle = Math.floor(days / 2);
  const median = ((levels[middle] ?? 0) + (levels[Math.floor((days - 1) / 2)] ?? 0)) / 2;
  const topFive = levels.slice(-5).reduce((a, b) => a + b, 0) / total;
  const billions = levels.filter((n) => n > 1e9).length;
  const three = data.filter((d) => d.agents.length >= 3).length;
  const regular = ranking.filter(([, count]) => count >= 30).length;
  const lead = ranking[0]?.[1] ?? 0;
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

  // First qualifying personality wins. Keep other matches, but avoid repeating
  // the same fact (e.g. three streak milestones) on the small terminal card.
  const earned: (Award & { group: string; badge: boolean })[] = [];
  function unlock(
    when: boolean,
    group: string,
    name: string,
    evidence: string,
    tagline: string,
    badge = false,
  ) {
    if (when) earned.push({ name, evidence, tagline, group, badge });
  }
  unlock(days >= 365, "days", "The Final Boss", active, "Roll the credits.");
  unlock(total > 1e10, "volume", "The Tokenmaxxer", volume, "The tokens must flow.");
  unlock(
    billions > 0,
    "peak",
    "The Token Billionaire",
    dayCount(billions) + " over 1B tokens",
    "Finally, a billionaire.",
  );
  unlock(streak.days >= 100, "streak", "Touch Grass", series, "The outdoors is still in beta.");
  unlock(streak.days >= 60, "streak", "Locked In", series, "Grass remains untouched.");
  unlock(
    (multiplier ?? 0) >= 100,
    "growth",
    "The Hockey Stick",
    ratio,
    "VCs would love this chart.",
  );
  unlock(
    comeback >= 30,
    "return",
    "We Are So Back",
    "7 days in a row after a " + comeback + "-day gap",
    "It was never over.",
  );
  unlock(
    three >= 5,
    "overlap",
    "The Orchestrator",
    dayCount(three) + " with 3+ agents",
    "You manage a team of robots.",
  );
  unlock(
    agents >= 5 && lead * 2 < days,
    "agents",
    "The Model Tourist",
    agents + " agents, most used on " + lead + " of " + active,
    "Collecting stamps in your terminal.",
  );
  unlock(
    agents >= 5,
    "agents",
    "The Agent Whisperer",
    agents + " distinct agents across " + active,
    "Everyone got the prompt.",
  );
  unlock(
    days >= 200 && agents >= 3,
    "agents",
    "The AI Maximalist",
    active + " across " + agents + " agents",
    "One terminal, many copilots.",
  );
  unlock(
    cacheShare !== null && cacheShare >= 0.99,
    "cache",
    "The Cache Me Outside",
    pct(cacheShare ?? 0) + " of tokens were cache reads",
    "How about that?",
  );
  unlock(
    cacheShare !== null && cacheShare > 0.95 && total >= 1e8,
    "cache",
    "The Cache Lord",
    pct(cacheShare ?? 0) + " cache reads across " + volume,
    "Why think twice?",
  );
  unlock(
    (cache ?? 0) > 1e9,
    "cache",
    "The Context Hoarder",
    short(cache ?? 0) + " cached tokens",
    "Some context is worth keeping.",
  );
  unlock(
    weekends >= 10 && weekendDays >= 0.8 * days,
    "weekend",
    "The Side Quest Enjoyer",
    weekends + " weekends, " + dayCount(days - weekendDays) + " on weekdays",
    "The main quest can wait.",
  );
  unlock(
    days >= 20 && weekendDays * 2 > days,
    "weekend",
    "The Weekend Warrior",
    weekendDays + " of " + active + " on weekends",
    "Your side project has a side project.",
  );
  unlock(
    quarterRatio >= 10,
    "quarter",
    "The Comeback Kid",
    "Q" + quarter + " reached " + quarterRatio.toFixed(1) + "× the volume of Q" + (quarter - 1),
    "Never count out the sequel.",
  );
  unlock(
    peak >= 100 * median,
    "peak",
    "The Unhinged",
    "Peak day hit " + (peak / median).toFixed(1) + "× the active-day median",
    "Are you okay?",
  );
  unlock(
    switches >= 3,
    "switch",
    "The Pivot Master",
    switches + " monthly leader changes",
    "New month, new stack.",
  );
  unlock(
    changed,
    "switch",
    "The Plot Twist",
    "Different top agents in H1 and H2",
    "A new lead enters the chat.",
  );
  unlock(
    maxDoubles >= 3,
    "growth",
    "The Blitzscaler",
    maxDoubles + " consecutive monthly doublings",
    "Exponential looks good on you.",
  );
  unlock(
    days >= 100 && !sums.slice(0, 6).some(Boolean),
    "season",
    "The Stealth Founder",
    active + " after a silent first half",
    "Out of stealth.",
  );
  unlock(
    sums.slice(0, 10).some(Boolean) && finalShare > 0.75,
    "season",
    "The Endgame",
    pct(finalShare) + " of tokens in NOV + DEC",
    "Saved it for the finale.",
  );
  unlock(
    days >= 100 && agents === 1,
    "loyal",
    "The Solo Founder",
    active + " with one agent",
    "A team of two, counting you.",
  );
  unlock(
    maxRising >= 5,
    "growth",
    "The Compounder",
    maxRising + 1 + " months of rising token volume",
    "Up and to the right.",
  );
  unlock(
    activeMonths.every((n) => n >= 15),
    "days",
    "The Consistency Enjoyer",
    "At least 15 active days in all 12 months",
    "The calendar is your canvas.",
  );
  unlock(days >= 250, "days", "The Daily Driver", active, "Your terminal knows the routine.");
  unlock(
    days >= 200 && total >= 1e9,
    "volume",
    "The Power User",
    active + " and " + volume,
    "Keyboard shortcuts have shortcuts.",
  );
  unlock(
    days >= 100 && lead >= 0.95 * days,
    "loyal",
    "The Main Character",
    "One agent on " + lead + " of " + active,
    "The rest are supporting roles.",
  );
  unlock(
    days >= 50 && agents === 1,
    "loyal",
    "The Monogamist",
    active + " with one agent",
    "One agent to rule them all.",
  );
  unlock(
    regular >= 3,
    "agents",
    "The Polyglot",
    regular + " agents on 30+ days each",
    "Fluent in multiple CLIs.",
  );
  unlock((multiplier ?? 0) >= 10, "growth", "The Accelerator", ratio, "That escalated quickly.");
  unlock(streak.days >= 30, "streak", "The Unstoppable", series, "One more day. Again.");
  unlock(
    multi > days / 3,
    "overlap",
    "The Multitasker",
    "Multiple agents on " + multi + " of " + active,
    "Tabs on tabs on tabs.",
  );
  unlock(
    agents >= 3,
    "agents",
    "The Explorer",
    agents + " distinct agents across " + active,
    "Take the scenic route.",
  );
  unlock(
    (multiplier ?? 0) >= 10,
    "growth",
    "The 10x Developer",
    ratio,
    "Ten times the tokens, anyway.",
    true,
  );
  unlock(
    days >= 10 && topFive >= 0.5,
    "burst",
    "The Burst Mode",
    "Top 5 days accounted for " + pct(topFive) + " of tokens",
    "Five days. One highlight reel.",
    true,
  );
  unlock(
    friday > 0,
    "weekday",
    "The Friday Deployer",
    "Fridays led with " + short(friday) + " tokens",
    "What could possibly go wrong?",
    true,
  );

  const winner = earned.find((a) => !a.badge);
  const publicAward = ({ name, evidence, tagline }: Award) => ({ name, evidence, tagline });
  const personality = winner
    ? publicAward(winner)
    : {
        name: "Year in Code",
        evidence: active + "   /   " + fmt(total) + (total === 1 ? " token" : " tokens"),
        tagline: "Every year starts with one prompt.",
      };
  const other = earned.filter((a) => a !== winner);
  const seen = new Set([winner?.group]);
  const highlights: string[] = [];
  for (const a of other) {
    if (seen.has(a.group)) continue;
    highlights.push(a.name);
    seen.add(a.group);
    if (highlights.length === 3) break;
  }
  return { title: personality.name, personality, achievements: other.map(publicAward), highlights };
}
