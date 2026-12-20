# /find-monster

The user is looking for a monster. Resolve it efficiently:

1. **Use `ttrpg-rules-5etools-query` first.** If the native tool is available,
   call it with the requested name and edition.
   ```
   query_5etools({
     entityType: "creature",
     name: "<name>",
     output: "markdown"
   })
   ```
   The equivalent CLI command works on all harnesses.

   ```bash
   .agents/bin/query-5etools --entity-type creature --name "<name>" --output markdown
   ```

   Set `preferRuleset` (`--prefer-ruleset`) to `2014` or `2024` if specified.
   Otherwise use `either`. Distinguish an unavailable mirror from an empty result.

2. **If that returns nothing**, broaden to a partial-name pass with `output: "summary"`.

3. **Still nothing?** Load `ttrpg-vault-navigation` and `ttrpg-library-search`,
   then search the books collection.
   ```
   .agents/bin/qmd search "<name>" -c books
   ```
   If hits, `.agents/bin/qmd get <id>` the most likely one and present it.

4. **For "where is X discussed across all my books"** — that's a prose lookup.
   Start at step 3. Use this prompt only when the user
   wants the actual statblock or canonical record.

5. **Output**:
   - Name, source book(s), CR, type, alignment.
   - Compact statblock if `query_5etools` was the hit.
   - List of book mentions if `qmd` was the hit.
   - **Offer next steps**: "Want me to make this Foundry-importable?"
     (`/foundry-monster` or `/convert-monster`), "Want me to find
     similar creatures at the same CR?" (re-query with filters).

Keep the response under one screen unless the user asks for more.

User input: $@
