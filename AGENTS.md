## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on natomato/money-minder (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Parallel worktrees

Setting up a worktree, its Playwright port and schema changes across branches: `docs/agents/worktrees.md`.

## Verifying work in CI

After committing a ticket's work to `dev`, push and watch the CI run until it finishes:

```sh
git push origin dev
run_id=$(gh run list --branch dev --commit "$(git rev-parse HEAD)" --limit 1 --json databaseId -q '.[0].databaseId')
gh run watch "$run_id" --exit-status
```

- Look the run up by the full SHA (`git rev-parse HEAD`); a short SHA matches nothing. The run can take a few seconds to appear after the push.
- A push to `dev` runs Vitest, Playwright, ESLint and TypeScript, then deploys to staging and runs a smoke test there. No need to ask before pushing to `dev`.
- The work is only done when the run passes. If it fails, read the failing job with `gh run view --job=<job-id> --log-failed`.
- Docs-only changes still get pushed, but you don't need to watch the run. First check the changed files with `git diff --name-only origin/dev..HEAD`. If anything other than docs changed (`*.md`, `docs/`), such as `app/`, `prisma/`, tests, config, package files or `.github/`, watch the run as usual.
