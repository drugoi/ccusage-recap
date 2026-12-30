import { dayCount, pct } from "../format.js";
import type { Rule } from "./rule.js";

export const volume = {
  tokenmaxxer: {
    name: "The Tokenmaxxer",
    category: "volume",
    personality: true,
    description: "Over 10 billion tokens",
    matches: ({ total }) => total > 1e10,
    evidence: ({ volume }) => volume,
    tagline: "The tokens must flow.",
  },
  "token-billionaire": {
    name: "The Token Billionaire",
    category: "peak",
    personality: true,
    description: "Over 1 billion tokens on one day",
    matches: ({ billionTokenDays }) => billionTokenDays > 0,
    evidence: ({ billionTokenDays }) => dayCount(billionTokenDays) + " over 1B tokens",
    tagline: "Finally, a billionaire.",
  },
  unhinged: {
    name: "The Unhinged",
    category: "peak",
    personality: true,
    description: "Peak day reaches 100× the median active day",
    matches: ({ peak, median }) => peak >= 100 * median,
    evidence: ({ peak, median }) =>
      "Peak day hit " + (peak / median).toFixed(1) + "× the active-day median",
    tagline: "Are you okay?",
  },
  "power-user": {
    name: "The Power User",
    category: "volume",
    personality: true,
    description: "200+ active days and at least 1 billion tokens",
    matches: ({ days, total }) => days >= 200 && total >= 1e9,
    evidence: ({ active, volume }) => active + " and " + volume,
    tagline: "Keyboard shortcuts have shortcuts.",
  },
  "burst-mode": {
    name: "The Burst Mode",
    category: "burst",
    personality: false,
    description: "10+ active days and at least half the tokens on the five busiest days",
    matches: ({ days, topFiveShare }) => days >= 10 && topFiveShare >= 0.5,
    evidence: ({ topFiveShare }) => "Top 5 days accounted for " + pct(topFiveShare) + " of tokens",
    tagline: "Five days. One highlight reel.",
  },
} as const satisfies Record<string, Rule>;
