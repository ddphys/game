# Project status

2026-12-29 · Tool guidance based on `c34077c2`. See [on-demand navigation](.agents/NAV.md).

Language and website access instructions checked against `0867e677` on 2026-12-28. See [AGENTS.md](AGENTS.md).

Current as of 2026-12-27. Checked the rules and Git status against `5adef69` on `main`. The previous rules check covered `7b415fe` on 2026-12-13. The project summary dates to 2026-12-08.

## Workstreams

| Workstream | Status | Next step | Plan |
| --- | --- | --- | --- |
| Game (`game/`) | awaiting decision | The owner reviews the new one-piece rigged low-poly Defis model (`game/js/hero.js`), vectors and camera, then gives the [v4 brief](docs/task-v4.md) to ChatGPT. See the [v3 review](docs/review-v3.md). | [Game concept](docs/concept.md) |
| Diorama rendering (`game/js/render.js`, `bake.js`) | awaiting decision | The owner checks for 60 fps on integrated graphics and a toy model look on their computer. Use `?quality=high`, `?quality=medium` or `?quality=low` to set quality. | [Game README](game/README.md) |
| Mascot for ddefis | deferred | Consider a design later, probably based on Defis. | [Characters](docs/concept.md#characters) |

## Open Git work

- `claude/relaxed-hamilton-0x3uzu` has an unmerged draft (`5cf3191`) with a wobble plan and an unconnected pendulum module.

## Awaiting the owner's decision

- Review the [references](docs/references.md) and proposed ideas. The draft remains unverified.

## Next step

The owner tests the game (`game/index.html`) and decides whether to enable GitHub Pages, then gives ChatGPT the v4 brief.
