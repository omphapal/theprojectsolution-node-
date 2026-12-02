# Agent skills inventory

Reviewed 2026-12-01. No third-party agent skill was installed or executed as part of this pass; the candidate `SKILL.md` files and installation behavior were reviewed before making that choice.

| Skill | Source | Purpose | Status | License notes | Decision |
|---|---|---|---|---|---|
| Frontend Design | [Anthropic skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Visual direction and craft guidance | Reviewed; not installed | Skill folder points to its `LICENSE.txt` (Apache-2.0); repository licensing is per skill | Its design principles reinforce the existing engineering-editorial direction; no external instruction files/scripts are needed for this code pass |
| Web Design Guidelines | [Vercel agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) | UI/accessibility review | Reviewed; not installed | Repository license was not confirmed from the inspected source path; verify before installing | Useful for a later named UI audit. The current source states its bundled rule snapshot is pinned to an upstream commit |
| UI UX Pro Max | [Next Level Builder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Design intelligence and recommendations | Reviewed; not installed | Root declares MIT; current repo discussion notes conflicting license metadata for a bundled `ui-styling` subskill | Defer installation until nested license metadata is resolved; the existing brand is already selected |

## Installation policy

- Keep skill files project-scoped if one is later installed; do not change global developer configuration.
- Review the exact skill's `SKILL.md`, scripts, package dependencies, supported agent, license, and destination before running any installer.
- Do not install skills that only restate project guidance or that introduce conflicting visual directions.
- Recheck upstream versions and terms at installation time; this is a dated research snapshot, not a permanent approval.
