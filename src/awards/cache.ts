import { short, pct } from "../format.js";
import type { Rule } from "./rule.js";

export const cache = {
  "cache-me-outside": {
    name: "The Cache Me Outside",
    category: "cache",
    personality: true,
    description: "At least 99% cache reads",
    matches: ({ cacheShare }) => cacheShare !== null && cacheShare >= 0.99,
    evidence: ({ cacheShare }) => pct(cacheShare ?? 0) + " of tokens were cache reads",
    tagline: "How about that?",
  },
  "cache-lord": {
    name: "The Cache Lord",
    category: "cache",
    personality: true,
    description: "Over 95% cache reads and at least 100 million tokens",
    matches: ({ total, cacheShare }) => cacheShare !== null && cacheShare > 0.95 && total >= 1e8,
    evidence: ({ cacheShare, volume }) => pct(cacheShare ?? 0) + " cache reads across " + volume,
    tagline: "Why think twice?",
  },
  "context-hoarder": {
    name: "The Context Hoarder",
    category: "cache",
    personality: true,
    description: "Over 1 billion cache-read tokens",
    matches: ({ cache }) => (cache ?? 0) > 1e9,
    evidence: ({ cache }) => short(cache ?? 0) + " cached tokens",
    tagline: "Some context is worth keeping.",
  },
} as const satisfies Record<string, Rule>;
