# Project tools

Choose tools independently. Use direct search for simple lookups. Prefer Serena for precise definitions and references during refactoring, Graphify for cross-module dependencies. Reuse configured tools. When the benefit justifies setup, including in Cloud, run only the needed command from the repository root. Never install on startup or for handoffs.

- `python3 .agents/nav.py serena ROOT FILE SYMBOL` takes a source root, a file relative to it and a name such as `Type/method`. Specify e.g. `--language python` if needed. Without a configured project it uses a temporary source snapshot which may omit dependencies.
- `python3 .agents/nav.py graphify DIR` extracts a local code graph. Scope it to a source directory. The last two lines give graph and CLI paths. Use `CLI explain NAME --graph GRAPH`. Reuse only for matching sources including local edits. Verify important links against source.

The [launcher](nav.py) installs only the selected tool in a reusable isolated environment outside the checkout. Use Python 3.11.5–3.14, preferably 3.12. Check trust, project limits and registry access. Never change network settings or send source to external services. If installation or a language server is unavailable or results are incomplete, use source search, compiler checks or tests and report gaps.

## Handoff

For unfinished work, draft when conflicting or lost context risks mistakes or repeated work, or when a new phase or responsibility warrants a fresh chat. Length alone is insufficient. Include the goal, decisions, limits, verified revision and changes, checks, gaps and next permitted step. Flag inaccessible material. Exclude secrets and private data.

Show one draft here and explain the benefit once. Continue authorized work here. Never open a chat, send context or move work without explicit owner approval. After a refusal, revisit only on material change.
