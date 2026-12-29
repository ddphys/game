# Game agent instructions

## Language · MIXED

Accept any input language. Use natural Russian for the owner, including questions, approvals, updates, reports, HTML and infographic labels or captions, even in Git. Avoid duplicate translations.

Write classroom scenarios, ЕГЭ problems, hints, jokes, dialogue and explanations in Russian. Write Three.js, input, simulation, mechanics and test documentation in English. Apply this split by subject to research, searches, tools, agents, prompts, handoffs, docs, reviews and GitHub writing. Use concise English for shared technical rules and Git metadata.

Keep local names, addresses and terms verbatim, including in searches and GitHub. Never translate or transliterate them. Preserve quotes, commands, paths, identifiers, machine values and localization. Keep permissions, conditions, exceptions, exact values, evidence, uncertainty, checks and stop rules intact.

## Website access

On a failed source, verify URL, content and error or HTTP status. Distinguish DNS, TLS, timeout, outage, rate limits, sign-in, registration and network restrictions. Compare authorized sessions and, if permitted, routes with and without VPN or proxy. Respect retry delays. Retry safely after meaningful changes. Never bypass controls or blindly resubmit. Network changes and new accounts require permission.

If blocked, promptly report the page, symptoms, attempts, known cause or uncertainty and impact. Request only the needed action (sign-in, registration, CAPTCHA or network switch). Continue independent work with other reliable sources. Recheck the original after the fix. Claim access only on verified content.

<!-- Synchronize shared decisions and exceptions across all copies in the project language. -->
## Scope

Apply these rules to file work. Give advice and explanations without edits.

## Start

Check the working branch and preserve others’ changes. Read “This project”, `STATE.md` and the relevant part of the plan in `docs/`. Open archives and long histories only for a specific question.

## Project status (STATE.md)

Keep `STATE.md` at the root even when idle. Before relying on it, compare its revision with recent `main` commits. Account for later changes, branches and PRs affecting the task. Report conflicts with files or Git and any missing access.

In the same PR update the date, verified revision and your rows when status, next step, blockers, unfinished Git work or accuracy changes. Skip date-only changes and listing the PR itself if the summary will remain accurate after merge. At handoff and project review reconcile the full list of open PRs and unmerged branches. Remove merged and completed items from the summary. Leave history in Git and plans.

Aim for 40 lines. Give each workstream a next step, plan link and one status — `in progress`, `awaiting decision`, `awaiting external input` (server, data, access) or `deferred`.

## Preferences and constraints

Record permanent rules in “Agreements” under “This project” only on explicit owner instruction. Keep one-off requests in scope. Give temporary limits a scope and review trigger. At decision time show any rule that materially limits the choice and the option it excludes.

## Prevent repeat mistakes

Check the goal on the first example. Can the learner solve a similar task independently? For recurring errors fix the cause in method, sequence, wording, diagram or code. Record the lesson where it applies and refine ineffective rules. Skip rules for one-offs.

## Git, checks and merges

- Branch from current `main`, commit and open a PR into `main` yourself. The owner has authorized this. Never push directly to `main`.
- For code or data run the checks under “This project”. For docs only, check changed links and run `git diff --check`.
- After checks including configured CI pass, merge your PR, including `AGENTS.md`, `CLAUDE.md` or `docs/prompts/`. Project-specific limits below take precedence. Only the owner merges edits to “Agreements” unless they specifically requested that decision change. Otherwise leave that PR open and report it.
- Flag site publication on merge. Distinguish files, commits, GitHub branches and `main`. If files cannot be written, supply text for transfer.

## Personal data

Never put student names, answers, photos or secrets in files, commits or PRs.

## Files

Git history persists. Use Markdown for material and SVG or code for diagrams and graphs. Compress photos to at most 300 KB. Keep PDFs, scans, videos and large files on the owner's Google Drive and commit links only. Build outputs from source. Commit generated pages only when “This project” identifies them as published directly from this repository. Only the owner may decide to move large files or purge them from history.

## Commands

Only on request. Keep command aliases for any assistant. If needed, open `AGENTS.md` on GitHub.

- **Project review** (`Ревизия проекта`) — run a [project review](docs/prompts/project-review.md).
- **Send context** (`Передача контекста`) — use “Send context” in the [handoff guide](docs/prompts/handoff.md).
- **Accept context** (`Принять контекст`) — use “Accept context” in the [same guide](docs/prompts/handoff.md).
<!-- End shared block -->

## This project

The game lives in [`game/`](game/README.md). It uses Three.js 0.160.1 (local copy in `game/vendor/`) and classic scripts with no build step. Double-click `game/index.html` to run it. GitHub Pages is not yet enabled.

After code changes, open `game/tests.html` and confirm all 17 tests pass (`Пройдено 17 из 17`). Open `game/index.html` and check that the console has no errors and both scenes and the physics layers work.

### Agreements

| Rule | Scope | Revisit |
| --- | --- | --- |
| Get the owner's approval to change an owner decision. | Game project | When the owner decides |
| Run the game in a desktop browser. Any engines, libraries and assets are allowed. | Game | When the owner decides to support phones or changes this rule |
| Publish the game on GitHub Pages. | Game | When the owner decides |
| Keep the character funny and the physics accurate. Let students explore physics hands-on. Give every action a goal. See the [project principles](docs/concept.md#project-principles). | All versions | When the owner decides |

### Workstream plans

- [Game concept](docs/concept.md) covers characters, modes and mechanics scenarios from the Unified State Exam (EGE).
- [V3 brief](docs/task-v3-threejs.md) covers the 3D port to Three.js by ChatGPT (complete).
- [V3 review](docs/review-v3.md) records the assessment, fixes and remaining work.
- [V4 brief](docs/task-v4.md) assigns polish to ChatGPT.
- [References](docs/references.md) cover physics humor, comics, memes and ready-made materials.

## Code navigation and chat handoff

Use direct search for simple lookups. When worthwhile, [run on demand](.agents/NAV.md) Serena for exact references or Graphify for module dependencies. At risk of context loss or a major transition, follow the same guide to draft a handoff and offer a switch. Moving requires explicit owner approval.
