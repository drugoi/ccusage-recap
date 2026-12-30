import type { Rule } from "./rule.js";

export const streak = {
  "touch-grass": {
    name: "Touch Grass",
    category: "streak",
    personality: true,
    description: "100 consecutive active days",
    matches: ({ streak }) => streak.days >= 100,
    evidence: ({ series }) => series,
    tagline: "The outdoors is still in beta.",
  },
  "locked-in": {
    name: "Locked In",
    category: "streak",
    personality: true,
    description: "60 consecutive active days",
    matches: ({ streak }) => streak.days >= 60,
    evidence: ({ series }) => series,
    tagline: "Grass remains untouched.",
  },
  "we-are-so-back": {
    name: "We Are So Back",
    category: "return",
    personality: true,
    description: "7 consecutive active days after a gap of 30+ days between records",
    matches: ({ comeback }) => comeback >= 30,
    evidence: ({ comeback }) => "7 days in a row after a " + comeback + "-day gap",
    tagline: "It was never over.",
  },
  unstoppable: {
    name: "The Unstoppable",
    category: "streak",
    personality: true,
    description: "30 consecutive active days",
    matches: ({ streak }) => streak.days >= 30,
    evidence: ({ series }) => series,
    tagline: "One more day. Again.",
  },
} as const satisfies Record<string, Rule>;
