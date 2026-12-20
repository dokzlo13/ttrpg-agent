# /foundry-monster

The user already has a monster concept or statblock and wants a Foundry-ready result.
Consult `ttrpg-foundry-enrichers` too if post-import notes would help.

1. If they provide a vault note path, load `ttrpg-vault-navigation` and read it.
2. If they provide raw statblock text, use that.
3. Output:

````markdown
Import Statblock:
```text
<plain importer-ready statblock>
```

Post-Import Foundry Notes:
- optional enriched text for actor/item/journal descriptions
````

4. Keep enrichers **out** of the import block.
5. If the source text is malformed, normalize it into the safest importer format.
6. If saving, follow `ttrpg-vault-navigation` and `ttrpg-vault-authoring`.
   Update a writable active monster note or create one with frontmatter,
   body wikilinks and `## Connections`. Preserve the source in any import,
   ingested book, transcript or played-session record.

User input: $@
