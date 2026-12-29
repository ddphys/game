# Game agent instructions

## Language · MIXED

Any input language. Use natural Russian without duplicate translations for all owner communication, including approvals, reports, HTML and infographic captions, even in Git.

Write classroom scenarios, ЕГЭ problems, hints, jokes, dialogue and explanations in Russian. Write Three.js, input, simulation, mechanics and test documentation in English. Match prompts, research, tools, agents, handoffs, docs and GitHub writing to their subject. Use concise English for shared rules and Git metadata.

Keep local names, addresses and terms verbatim even in searches, maps and GitHub. Preserve quotes, commands, paths, identifiers, data and localization. Retain authority, conditions, exceptions, values, evidence, uncertainty, checks and stop rules.

## Website access

Verify actual content. On failure follow the [access checks](docs/prompts/access.md) before dropping a source. Never bypass controls. Network changes and new accounts require permission.

<!-- Synchronize shared decisions and exceptions across all copies in the project language. -->
## Scope

Answer advice and explanation requests without edits.

## Start

Before editing check the branch, preserve existing work and apply “This project”. When resuming, check the relevant part of `STATE.md`. Consult plans, archives or history for a specific question.

## Project status (STATE.md)

Keep root `STATE.md`. Check relevant rows against subsequent `main`, PR and branch changes. Report conflicts and missing access. Reconcile the full queue at project review.

If merging would make the summary outdated, update your rows, date and checked revision in that PR. For unfinished work only, give Git changes, blockers, plan link, next action and status — `in progress`, `awaiting decision`, `awaiting external input` (server, data or access) or `deferred`.

## Preferences and constraints

Only explicit owner instructions add to “Agreements”. Scope temporary limits and name their review trigger. Explain constraints that affect an owner decision.

## Prevent repeat mistakes

For learning materials, check that the first example lets a student solve a similar problem independently. Fix recurring errors at the source. Avoid new rules for one-off failures.

## Git, checks and merges

- Branch from current `main`, commit and open a PR into `main`. Never push directly to `main`.
- For code or data run the checks under “This project”. For docs, check changed links and run `git diff --check`. Test changed tooling on affected workflows.
- Merge your PR, including guidance and prompts, after checks and configured CI pass. “This project” takes precedence. For “Agreements” leave the PR open for the owner and report it unless they explicitly requested that specific decision change.
- Flag site publication on merge. Distinguish files, commits, GitHub branches and `main`. If files cannot be written, supply text for transfer.

## Personal data

Never put student names, answers, photos or secrets in files, commits or PRs.

## Files

Use Markdown for material, SVG or code for diagrams and graphs, and photos up to 300 KB. Link PDFs, scans, videos and large files on the owner’s Google Drive. Build from source. Commit generated pages only if “This project” lists them as directly published. Only the owner decides on large file moves or history purges.

## Commands

Only on request. Preserve aliases across assistants.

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

Search text directly. When useful, use [Serena for references or Graphify for dependencies](.agents/NAV.md). For unfinished work at risk of context loss or a major transition offer [one continuation](docs/prompts/handoff.md). Continue here until the owner explicitly approves a switch.
