# Maintaining agent instructions

Reviewed against official guidance on 2026-09-20. These are criteria for editing
this project's instructions, not a request to switch models or providers.

- Keep descriptions specific enough to route correctly. Put conditional detail
  in references, and preserve exact protocols where format, ownership, or data
  safety depends on them. Remove duplicate reminders and unnecessary mandatory
  reading. [OpenAI: skills and prompts for Astra](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra)
- Describe the intended result, relevant context, and real decision boundaries.
  Avoid prescribing private reasoning. Preserve session authorization and define
  completion by the requested outcome plus proportionate checks. Do not add a
  confirmation cycle to already authorized work. [OpenAI: Astra guidance](https://developers.openai.com/api/docs/guides/latest-model#prompting-best-practices)
- Prefer small edits, concise progress, and a self-contained final account.
  Batch independent lookups and keep the lead productive during bounded
  delegation. Carry the original task and constraints through compaction; report
  unresolved work honestly. [Anthropic: Fable 5.1 prompting](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-1)

Apply those criteria within this workspace's source priority, read-only imports,
canon review, cleanup confirmation, cache isolation, and generated-adapter
boundaries. More capable models do not remove those constraints. Check runtime
tool availability instead of inferring capabilities from a model or harness
name. Keep provider, model, and effort settings unchanged unless requested.
