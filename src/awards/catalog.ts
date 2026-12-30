import { calendar } from "./calendar.js";
import { volume } from "./volume.js";
import { streak } from "./streak.js";
import { growth } from "./growth.js";
import { agents } from "./agents.js";
import { cache } from "./cache.js";

// Object keys are stable IDs independent of display names.
export const topics = [calendar, volume, streak, growth, agents, cache] as const;
export const rules = { ...calendar, ...volume, ...streak, ...growth, ...agents, ...cache };
export type AwardId = keyof typeof rules;

export const priority = [
  "final-boss",
  "tokenmaxxer",
  "token-billionaire",
  "touch-grass",
  "locked-in",
  "hockey-stick",
  "we-are-so-back",
  "orchestrator",
  "model-tourist",
  "agent-whisperer",
  "ai-maximalist",
  "cache-me-outside",
  "cache-lord",
  "context-hoarder",
  "side-quest-enjoyer",
  "weekend-warrior",
  "comeback-kid",
  "unhinged",
  "pivot-master",
  "plot-twist",
  "blitzscaler",
  "stealth-founder",
  "endgame",
  "solo-founder",
  "compounder",
  "consistency-enjoyer",
  "daily-driver",
  "power-user",
  "main-character",
  "monogamist",
  "polyglot",
  "accelerator",
  "unstoppable",
  "multitasker",
  "explorer",
  "10x-developer",
  "burst-mode",
  "friday-deployer",
] as const satisfies readonly AwardId[];
