---
name: creative-brainstorm
description: Generate and curate structurally distinct alternatives for open-ended creative design. Use when several viable directions would help; not for source lookup or implementation.
---

# Creative brainstorm

This workflow is an isolated **idea generator and curator**, not a general worker.
Its internal stages use only the supplied brief: no fact retrieval, repository or
vault inspection, Foundry operations, browsing, file writes, or commands. Disable
tools where the runner supports that restriction; otherwise explicitly forbid
tool use in each stage's instructions.

## Main-agent responsibility

Before invocation, the main agent must do any required lookup, reading, rules retrieval, or project inspection. Supply a self-contained creative brief containing the relevant facts and only the context the creative agents should see. Include, when material:

- the creative task and desired effect;
- established context that proposals must preserve;
- hard constraints and known facts;
- unwanted patterns or already-rejected approaches;
- desired novelty level and shortlist size.

Do not use the chain to discover missing context or perform follow-up operations. After it returns possibilities, the main agent remains responsible for fact-checking, selecting or adapting an idea, editing files, and carrying out any implementation.

Apply this workflow when an open-ended brief can support several valid answers and benefits from independent mechanisms, contrasting creative lenses, or a diversity-preserving shortlist. The main agent remains the owner of the broader task and uses the curated ideas as design input.

## Invocation

The workflow is defined once in
`.agents/chains/creative-brainstorm/spec.json` — four lens briefs, the candidate
schema, the curator prompt, and both agent personas. Each harness runs it a
different way. **Use the one your harness actually has**; do not attempt the pi
path elsewhere.

### pi

1. Call `subagent({ action: "list" })`, as required before execution.
2. Confirm the project chain with `subagent({ action: "get", chainName: "creative-brainstorm", agentScope: "project" })`, then read `.pi/chains/creative-brainstorm.chain.json` (generated from the spec).
3. Pass the file's native `chain` array to `subagent` with the user's free-form brief as `task`, `context: "fresh"`, `async: false`, `worktree: false`, and `artifacts: false`. Do not rewrite or expand the saved workflow. The two named agents are internal chain stages and must not be invoked directly.
4. Return the curator's shortlist readably; do not run a refinement loop.

Users can also run the saved chain directly:

```text
/run-chain creative-brainstorm -- <self-contained free-form creative brief>
```

### Claude Code

Run the generated workflow, passing the brief as `args`:

```text
.claude/workflows/creative-brainstorm.js
```

It fans the four lenses out in parallel, then barriers into the curator. The
personas and schema are baked in; do not restate them.

### Codex

Read `.agents/chains/creative-brainstorm/spec.json` for the lens briefs, personas,
candidate fields, and curation contract. The project does not provide a Codex
chain runner; native collaboration tools may still be available in the session.

When available, delegate one independent lens per task with a fresh context
(`fork_turns: "none"` when supported), the self-contained brief, the ideator
persona, and the candidate contract. Explicitly forbid tool use and omit other
lenses' results. Respect the exposed concurrency limit; the main agent may work
one remaining lens locally while others run. These are internal stages of this
workflow, not separately invocable project personas.

When delegation is unavailable, work the four lenses inline as separate passes.
An inline pass cannot guarantee context isolation; do not claim that it does.
Produce the spec's 2–3 candidates per lens. Once every lens is complete, apply
the curator persona and contract to the pooled, anonymized candidates. Return
the shortlist without an automatic refinement loop.

Whatever the harness, the caller must supply a self-contained brief: the chain
looks nothing up.
