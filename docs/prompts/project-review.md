# Project review

Ensure the next session's documents match the project.

1. Read `AGENTS.md`, `CLAUDE.md`, `README.md`, `STATE.md` and plans in `docs/` except `docs/archive/`.
2. Check `STATE.md` against open PRs, unmerged branches, recent commits, plan milestones and actual implementation. Find unlisted branches with outstanding work against `main`.
3. Compare the shared `AGENTS.md` block and `docs/prompts/` with the reference on `ddphys/edu` at `main`. Report differences. Never fix them in just one repository. Change the shared block everywhere together.
4. Identify the source, scope and reason for each restriction or preference affecting a current choice. Check whether the relevant phase ended. Distinguish user requirements from agent assumptions. Age alone proves nothing. Tabulate disputed rules with columns for rule and location, excluded option, reason to reconsider, and recommendation (keep, narrow or remove).
5. For repeat mistakes, examine one instance. What prevented success? Where could it have been caught earlier? Propose one preventive change.
6. You may fix broken links with known targets, consolidate equivalent duplicates and remove completed work from `STATE.md` and plans when files or checks confirm completion. Propose everything else for approval.
7. End with changes and decisions left to the owner. One line suffices if nothing is disputed. Keep no separate review log.
