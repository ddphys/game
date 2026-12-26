# Session handoff

## Send context

1. Follow `AGENTS.md` to update “Current as of”, your workstream, “Open Git work” and “Next step” in `STATE.md`. For unresolved issues, say where you got stuck, what changed and how to tell if it helped.
2. Commit and push to the working branch. Verify the commit on GitHub. List unpushed local changes and explain how to transfer them.
3. End with this message for the next chat. If the GitHub write failed, include the full summary in the message.

   > Accept context. Repository `<owner/repo>`, branch `<branch>`, STATE.md at `<link>`. Next, `<action>`.

## Accept context

1. Read `AGENTS.md` and `STATE.md` on the specified branch.
2. Check “Current as of” against Git history and verify branches and PRs in “Open Git work”.
3. Say whether work can resume at “Next step”, what changed since handoff and which file, edit or check is missing.
4. Resume only when the user asks. First confirm what is done and what remains uncertain.
