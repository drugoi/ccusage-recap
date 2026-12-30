import type { Rule } from "./rule.js";

const tenfoldGrowth = {
  matches: ({ multiplier }) => (multiplier ?? 0) >= 10,
  evidence: ({ ratio }) => ratio,
} satisfies Pick<Rule, "matches" | "evidence">;

export const growth = {
  "hockey-stick": {
    name: "The Hockey Stick",
    category: "growth",
    personality: true,
    description: "A later peak month reaches 100× the first active month",
    matches: ({ multiplier }) => (multiplier ?? 0) >= 100,
    evidence: ({ ratio }) => ratio,
    tagline: "VCs would love this chart.",
  },
  "comeback-kid": {
    name: "The Comeback Kid",
    category: "quarter",
    personality: true,
    description:
      "Latest completed quarter reaches 10× the preceding nonzero quarter, both in the selected year",
    matches: ({ quarterRatio }) => quarterRatio >= 10,
    evidence: ({ quarterRatio, quarter }) =>
      "Q" + quarter + " reached " + quarterRatio.toFixed(1) + "× the volume of Q" + (quarter - 1),
    tagline: "Never count out the sequel.",
  },
  blitzscaler: {
    name: "The Blitzscaler",
    category: "growth",
    personality: true,
    description: "At least 3 consecutive month-to-month doublings from a positive base",
    matches: ({ maxDoubles }) => maxDoubles >= 3,
    evidence: ({ maxDoubles }) => maxDoubles + " consecutive monthly doublings",
    tagline: "Exponential looks good on you.",
  },
  compounder: {
    name: "The Compounder",
    category: "growth",
    personality: true,
    description: "6 consecutive active months of strictly increasing volume",
    matches: ({ maxRising }) => maxRising >= 5,
    evidence: ({ maxRising }) => maxRising + 1 + " months of rising token volume",
    tagline: "Up and to the right.",
  },
  accelerator: {
    name: "The Accelerator",
    category: "growth",
    personality: true,
    description: "A later peak month reaches 10× the first active month",
    ...tenfoldGrowth,
    tagline: "That escalated quickly.",
  },
  "10x-developer": {
    name: "The 10x Developer",
    category: "growth",
    personality: false,
    description: "Uses the Accelerator threshold",
    ...tenfoldGrowth,
    tagline: "Ten times the tokens, anyway.",
  },
} as const satisfies Record<string, Rule>;
