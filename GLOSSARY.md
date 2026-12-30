# ccusage-recap

A year in review of coding agent activity, based on local logs or an existing daily usage export.

## Language

**Local scan**: A reading of coding agent logs on this machine to collect daily usage for the selected year. Importing an existing daily usage export skips the local scan.
_Avoid_: Data import, log sync

**Agent ranking**: The list of coding agents ordered by the number of days each was active from the start of the selected year through the date shown. The final ranking covers the entire reporting period.
_Avoid_: Token ranking, top agents

**Your Companions**: The recap scene showing how the **agent ranking** evolves and how often multiple agents were active on the same day.
_Avoid_: Agent summary

**Final card**: The summary left on screen when the animated recap finishes. It includes the year's key figures, weekly token usage and any **highlights**. As space grows, the card adds the activity calendar, the full **agent ranking** and monthly token usage in that order, keeping every section already shown.
_Avoid_: Last scene, closing frame

**Award**: A playful description of a pattern in recorded activity, with a name, a supporting fact and a tagline.
_Avoid_: Productivity score

**Personality**: The main **award** for a recap with recorded activity. Its title comes from the first matching rule eligible for that role, with “Year in Code” as the fallback.
_Avoid_: Top achievement

**Achievement**: An earned **award** other than the **personality**, including awards that can only be achievements.
_Avoid_: Secondary title

**Highlights**: Up to three **achievements** selected for the **final card**, each from a different category and excluding the **personality** category.
_Avoid_: Top three awards
