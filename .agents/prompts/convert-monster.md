# /convert-monster

Convert the user's monster using this order of operations:

1. **Read the source statblock carefully.** Also consult `ttrpg-foundry-statblock-importer`
   for the import block shape and `ttrpg-foundry-enrichers` for any optional
   post-import notes.
   - pasted text beats memory
   - first load `ttrpg-vault-navigation` for any vault or book file, then read the exact section

2. **Prefer an existing 5e creature.**
   Benchmark against local records using `ttrpg-rules-5etools-query` and
   `query_5etools` or `.agents/bin/query-5etools`.
   Try in order:
   - direct replacement
   - close analogue with changes
   - full rebuild only if needed

3. **Ask only if missing:**
   - ruleset: 2014 or 2024
   - party level
   - difficulty: chump / standard / tough / boss

4. **Save the result unless the user requested chat only.** Follow `ttrpg-vault-navigation` and `ttrpg-vault-authoring`. Use `vault/notes/mechanics/monsters/<slug>.md` by default. Include frontmatter, body wikilinks and `## Connections` for relevant sources, monsters, locations or factions.

5. **Respond in this shape:**

````markdown
Conversion summary
- direct replacement / analogue / rebuild
- target CR and why
- major changes

Import Statblock:
```text
<plain WotC-style importer-ready statblock>
```

Post-Import Foundry Notes:
- only if useful
- use enrichers here, not inside the import block
````

6. **Inside the main import block:**
   - use plain text only
   - no Foundry enrichers
   - follow `ttrpg-foundry-statblock-importer`

7. **After writing the note**, mention where it was saved.

If the source is already basically a 5e creature, push back briefly and suggest
using the canonical statblock instead.

User input: $@
