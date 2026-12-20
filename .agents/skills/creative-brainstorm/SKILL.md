---
name: creative-brainstorm
description: Generate and curate structurally distinct alternatives for open-ended creative design. Use when several viable directions would help; not for source lookup or implementation.
---

# Creative brainstorm

Use this workflow for **idea generation and curation**. Its internal stages use
only the supplied brief. They must avoid fact retrieval, repository or vault
inspection, Foundry operations, browsing, file writes and commands. Disable
tools where the runner supports that restriction. Otherwise explicitly forbid
tool use in each stage's instructions.

## Main-agent responsibility

Before invocation, the main agent must do any required lookup, reading, rules retrieval, or project inspection. Supply a self-contained creative brief containing the relevant facts and only the context the creative agents should see. Include, when material:

- the creative task and desired effect;
- established context that proposals must preserve;
- hard constraints and known facts;
- unwanted patterns or already-rejected approaches;
- desired novelty level and shortlist size.

Do not use the workflow to discover missing context or perform follow-up operations. After it returns possibilities, the main agent remains responsible for fact-checking, selecting or adapting an idea, editing files, and carrying out any implementation.

Apply this workflow when an open-ended brief can support several valid answers and benefits from independent mechanisms, contrasting creative lenses, or a diversity-preserving shortlist. The main agent remains the owner of the broader task and uses the curated ideas as design input.

## Invocation

The workflow is defined once in
`.agents/chains/creative-brainstorm/spec.json` — four lens briefs, the candidate
schema, the curator prompt, and both agent personas. Each harness runs it a
different way. **Use the one your harness actually has.** Use the pi
instructions only under pi.

### pi

Confirm that the project personas are available with
`subagent({ action: "list", options: { agentScope: "project" } })`. From the
repository root, pass the verified brief to the generated pi-subagents script.
Both personas are internal stages. Never launch them individually.

```js
subagent({
  workflow: "./.pi/workflows/creative-brainstorm.js",
  args: { task: "<self-contained creative brief>" },
  async: false,
  worktree: false,
  options: { context: "fresh", agentScope: "project", artifacts: false }
})
```

The script waits for all four independent batches before asking the curator
for one shortlist. Present that result without an automatic refinement loop.
To check the workflow without launching agents, use
`subagent({ action: "validate", workflow: "./.pi/workflows/creative-brainstorm.js" })`.
If Pi has no workflow support, follow the inline fallback described below.

### Claude Code

Run the generated workflow, passing the brief as `args`:

```text
.claude/workflows/creative-brainstorm.js
```

It runs the four lenses in parallel and waits for all results before curation.
The workflow already contains the personas and schema.

### Codex

Read `.agents/chains/creative-brainstorm/spec.json` for the lens briefs, personas,
candidate fields, and curation contract. Check which native collaboration tools
the current Codex session exposes.

When available, delegate one independent lens per task with a fresh context
(`fork_turns: "none"` when supported), the self-contained brief, the ideator
persona, and the candidate contract. Explicitly forbid tool use and omit other
lenses' results. Respect the exposed concurrency limit. The main agent may work
one remaining lens locally while others run. Keep both personas internal to
the workflow.

When delegation is unavailable, work the four lenses inline as separate passes.
An inline pass cannot guarantee context isolation.
Produce the spec's 2–3 candidates per lens. Once every lens is complete, apply
the curator persona and contract to the pooled, anonymized candidates. Return
the shortlist without an automatic refinement loop.

Whatever the harness, supply a self-contained brief. The workflow performs
no lookups.
