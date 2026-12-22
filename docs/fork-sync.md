# Fork synchronization

This repository is the `psikent/skills` fork of `mattpocock/skills`.

## Workflow

[`.github/workflows/sync-upstream.yml`](../.github/workflows/sync-upstream.yml) runs daily at 03:17 UTC and supports manual dispatch. It checks out `main` with full history, fetches `upstream/main`, and merges it into the fork. A fast-forward is used when possible. A merge commit records the integration when the fork has its own commits.

The workflow has only schedule and manual triggers. Its synchronization commit therefore does not start another synchronization run. A push race or a merge conflict stops the job before it pushes. The log lists unmerged paths for a conflict, and the workflow never force-pushes or silently replaces fork commits. GitHub disables scheduled workflows by default for newly forked public repositories, so enable Actions and this workflow before relying on the daily run.

## Invocation transformation

After a successful merge, `scripts/remove-disable-model-invocation.mjs` scans every `skills/**/SKILL.md` file and removes the exact YAML boolean field `disable-model-invocation: true` from its frontmatter. This field is the Claude Code user-invocation restriction.

For each skill, the script also scans its sibling `agents/openai.yaml` file and removes `policy.allow_implicit_invocation: false`. This field is the matching Codex restriction. Other frontmatter, policy fields, metadata, body text, and files outside these two fields stay unchanged. Skills without a sibling Codex metadata file are left as they are.

The resulting fork makes these skills reachable by both user and model in Claude Code and Codex. This is an intentional behavior change from upstream and applies to every matching skill, including skills in `in-progress/`. The script preserves upstream descriptions, README grouping text, human-facing docs, skill bodies, and all other frontmatter. Those texts retain upstream terminology, so this section is the fork-specific source of truth for the runtime invocation behavior.

## Verification

The workflow runs both checks after the transformation.

```bash
npm ci
npm run test:sync
npm run check-frontmatter
```

The offline tests cover field removal, absent fields, false values, quoted values, CRLF files, body text, and unrelated files.

## Safety boundary

The workflow writes only with the repository `GITHUB_TOKEN` and requests `contents: write` at the sync job level. The write token is exposed only to the final push step. It uses the fixed upstream URL, preserves the full Git history, and pushes `HEAD` to `main` without force. A failed merge, failed test, failed frontmatter check, or remote push rejection leaves the remote fork unchanged. Resolve conflicts in a reviewed commit, then run the workflow manually again.
