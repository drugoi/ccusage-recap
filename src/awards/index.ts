import type { ActivityFacts } from "../activity/index.js";
import { fmt } from "../format.js";
import { priority, rules, type AwardId } from "./catalog.js";
import { awardFacts } from "./patterns.js";
import type { Category } from "./rule.js";

export type Award = Readonly<{ name: string; evidence: string; tagline: string }>;
export type Awards = Readonly<{
  title: string;
  personality: Award;
  achievements: readonly Award[];
  highlights: readonly string[];
}>;

export function awards(activity: ActivityFacts): Awards {
  const facts = awardFacts(activity);
  const earned = priority.filter((id) => rules[id].matches(facts));
  const winner = earned.find((id) => rules[id].personality);
  function describe(id: AwardId): Award {
    const { name, evidence, tagline } = rules[id];
    return { name, evidence: evidence(facts), tagline };
  }
  const personality = winner
    ? describe(winner)
    : {
        name: "Year in Code",
        evidence:
          facts.active + "   /   " + fmt(facts.total) + (facts.total === 1 ? " token" : " tokens"),
        tagline: "Every year starts with one prompt.",
      };
  const seen = new Set<Category>();
  if (winner) seen.add(rules[winner].category);
  const achievements: Award[] = [];
  const highlights: string[] = [];
  for (const id of earned) {
    if (id === winner) continue;
    achievements.push(describe(id));
    const { category, name } = rules[id];
    if (highlights.length < 3 && !seen.has(category)) {
      highlights.push(name);
      seen.add(category);
    }
  }
  return { title: personality.name, personality, achievements, highlights };
}
