import { dayCount, short, pct } from "../format.js";
import type { Rule } from "./rule.js";

export const calendar = {
  "final-boss": {
    name: "The Final Boss",
    category: "days",
    personality: true,
    description: "At least 365 active days",
    matches: ({ days }) => days >= 365,
    evidence: ({ active }) => active,
    tagline: "Roll the credits.",
  },
  "side-quest-enjoyer": {
    name: "The Side Quest Enjoyer",
    category: "weekend",
    personality: true,
    description: "10+ distinct weekends and at least 80% of active days on weekends",
    matches: ({ days, weekends, weekendDays }) => weekends >= 10 && weekendDays >= 0.8 * days,
    evidence: ({ days, weekends, weekendDays }) =>
      weekends + " weekends, " + dayCount(days - weekendDays) + " on weekdays",
    tagline: "The main quest can wait.",
  },
  "weekend-warrior": {
    name: "The Weekend Warrior",
    category: "weekend",
    personality: true,
    description: "20+ active days, more than half on weekends",
    matches: ({ days, weekendDays }) => days >= 20 && weekendDays * 2 > days,
    evidence: ({ active, weekendDays }) => weekendDays + " of " + active + " on weekends",
    tagline: "Your side project has a side project.",
  },
  "stealth-founder": {
    name: "The Stealth Founder",
    category: "season",
    personality: true,
    description: "No records in January–June and 100+ active days in July–December",
    matches: ({ days, sums }) => days >= 100 && !sums.slice(0, 6).some(Boolean),
    evidence: ({ active }) => active + " after a silent first half",
    tagline: "Out of stealth.",
  },
  endgame: {
    name: "The Endgame",
    category: "season",
    personality: true,
    description:
      "As of December, over 75% of tokens in November and December with earlier activity",
    matches: ({ sums, finalShare }) => sums.slice(0, 10).some(Boolean) && finalShare > 0.75,
    evidence: ({ finalShare }) => pct(finalShare) + " of tokens in NOV + DEC",
    tagline: "Saved it for the finale.",
  },
  "consistency-enjoyer": {
    name: "The Consistency Enjoyer",
    category: "days",
    personality: true,
    description: "At least 15 active days in every month",
    matches: ({ activeDaysByMonth }) => activeDaysByMonth.every((n) => n >= 15),
    evidence: () => "At least 15 active days in all 12 months",
    tagline: "The calendar is your canvas.",
  },
  "daily-driver": {
    name: "The Daily Driver",
    category: "days",
    personality: true,
    description: "250+ active days",
    matches: ({ days }) => days >= 250,
    evidence: ({ active }) => active,
    tagline: "Your terminal knows the routine.",
  },
  "friday-deployer": {
    name: "The Friday Deployer",
    category: "weekday",
    personality: false,
    description: "Friday leads all weekdays strictly by total tokens",
    matches: ({ friday }) => friday > 0,
    evidence: ({ friday }) => "Fridays led with " + short(friday) + " tokens",
    tagline: "What could possibly go wrong?",
  },
} as const satisfies Record<string, Rule>;
