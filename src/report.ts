import {
  analyzeActivity,
  type Activity,
  type DailyRecord,
  type Insights,
  type Period,
  type Streak,
} from "./activity/index.js";
import { awards, type Awards } from "./awards/index.js";

export type { Activity, DailyRecord, Period, Streak } from "./activity/index.js";

export type ActiveReport = Readonly<{
  json: Activity & Awards & { readonly peak: string; readonly streak: Streak };
  insights: Insights;
}>;
type Report =
  | ActiveReport
  | Readonly<{
      json: Activity & {
        title: "Year in Code";
        personality: null;
        achievements: readonly [];
        highlights: readonly [];
        readonly peak: null;
        readonly streak: null;
        readonly days: 0;
        readonly cacheShare: null;
      };
      insights: null;
    }>;

export function report(rows: readonly DailyRecord[], period: Period): Report {
  const facts = analyzeActivity(rows, period);
  if (!facts.insights)
    return {
      json: {
        ...facts.activity,
        title: "Year in Code",
        personality: null,
        achievements: [],
        highlights: [],
        days: 0,
        cacheShare: null,
        peak: null,
        streak: null,
      },
      insights: null,
    };
  return {
    json: {
      ...facts.activity,
      ...awards(facts),
      peak: facts.peak,
      streak: facts.streak,
    },
    insights: facts.insights,
  };
}
