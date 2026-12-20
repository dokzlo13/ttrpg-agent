# /bootstrap

Interactive first-run setup for a fresh `ttrpg-agent` clone. **You are the
conversation; `.agents/harness` is the machinery.** Do not re-implement
dependency checks, installs, or directory creation in chat — the script owns all
of that, identically on every harness.

Optional focus from the user: `$@`

Hard rules:

- Never ask for secrets in chat or print `.env` contents. Have the user enter
  credentials locally and check only whether each setting is present.
- `.env` may be created and edited. `imports/`, `vault/` and `.cache/` are
  gitignored local data areas.
- Never pre-fetch Tier L artifacts to "be helpful" — a fresh clone must be
  usable without a multi-gigabyte download.
- Use the user's existing authorization. Obtain consent for any additional
  paid, destructive, or network operations before proceeding with them.

## 1. Check

Run from the repository root with Node.js 24+ and npm. On a fresh clone even
the first check may install the harness's own `smol-toml` dependency locally.
Loading the environment contract also creates the directory skeleton.

```bash
.agents/harness bootstrap --check
```

Every row is `PASS` / `FAIL` / `SKIP` / `DEFERRED`, grouped by tier,
with the exact remediation command where one exists.

## 2. Explain, in plain language

Do not read the table aloud. Say what is wrong, what it costs, and what to do:

- **Tier G — their machine.** Anything failing here they must install
  themselves; the script deliberately never installs system packages. Give them
  the exact command from the report.
- **Tier T — the project's own environments.** Fixable by this bootstrap.
- **Tier L — optional or deferred downloads.** Explain the sizes and triggers
  in the report. The locked qmd runtime needs `.agents/cli/qmd/install.sh` and
  the 5etools mirror needs an explicit vendor sync. Model downloads and the
  Craig transcription environment can wait until the corresponding tools run.
- **`.env` gaps.** Which keys are unset and exactly what each one gates.

## 3. Offer to apply

If anything in Tier T or `.env` is fixable:

```bash
.agents/harness bootstrap --apply
```

This installs the harness dependencies and the enabled Tier T environments.
It creates a missing `.env` from `.env.example` and syncs all adapters if it
detects a harness on `PATH`. Existing `.env` files keep their current values.
Re-run `--check` afterwards and confirm what changed.

## 4. Configure `.env` conversationally

Read `.agents/prompts/_partials/bootstrap-context.md` from the repository
root. Follow its configuration guidance for the features the user wants.
Skip questions already answered and keep optional credentials local.

## 5. Optional data sources

Empty folders are fine. Follow the same partial for the requested sources.
Load `ttrpg-vault-navigation` before using imports, the vault or qmd.

## 6. Verify

Run `.agents/harness verify`. Check `.agents/bin/qmd status` and
`.agents/bin/qmd collection list` when qmd is installed. If the mirror is
available, run `.agents/bin/query-5etools --entity-type creature --name goblin
--output summary`. Distinguish skipped tests from failures and passes.

## 7. Finish

Tell them:

- which harnesses were detected and configured;
- what is still failing and whose job it is;
- what will download on first use, and roughly when;
- the two or three commands they will actually use day to day.
