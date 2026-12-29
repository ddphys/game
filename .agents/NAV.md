# Project tools

Search directly for text. Reuse configured tools. Run from the repository root only when the result justifies setup.

- `python3 .agents/nav.py serena ROOT FILE SYMBOL --mode refs` shows references. Supply a source root, relative file and name such as `Type/method`. Use `--mode body` for definitions or `--mode both` for both. Repeat `--also FILE SYMBOL` to share one server. For overloads use the exact indexed name returned. An unconfigured project uses a snapshot that can omit dependencies. Specify `--language python` if needed.
- `python3 .agents/nav.py graphify DIR` extracts a local code graph. Scope it to the relevant source. The last lines give graph and CLI paths for `CLI explain NAME --graph GRAPH`. Reuse while sources including local edits match. Graph edges can conflate overloads. Confirm callers against source, Serena or the compiler before a refactor.

The [launcher](nav.py) installs the selected tool on demand outside the checkout. `python3 .agents/nav.py status` checks availability without installing. Use Python 3.11.5–3.14, preferably 3.12. Check project trust, permissions and registry access. Never change network settings or send source to external services. If tools fail, use source search, compiler checks or tests. Report gaps.

## Handoff

No navigation tools are needed for a [continuation](../docs/prompts/handoff.md).
