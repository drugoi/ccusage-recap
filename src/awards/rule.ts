import type { AwardFacts } from "./patterns.js";

export type Category =
  | "days"
  | "volume"
  | "peak"
  | "streak"
  | "growth"
  | "return"
  | "overlap"
  | "agents"
  | "cache"
  | "weekend"
  | "quarter"
  | "switch"
  | "season"
  | "loyal"
  | "burst"
  | "weekday";

export type Rule = Readonly<{
  name: string;
  category: Category;
  personality: boolean;
  description: string;
  matches(facts: AwardFacts): boolean;
  evidence(facts: AwardFacts): string;
  tagline: string;
}>;
