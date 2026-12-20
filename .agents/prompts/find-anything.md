# /find-anything

Open-ended search across the full local library. Use when the user's question
isn't structured (otherwise prefer `/find-monster` or a direct `query_5etools`).

1. **Load `ttrpg-vault-navigation` and decide the collection scope.**
   - For book/reference questions, start with `-c books`.
   - For campaign-note questions, use `-c notes`.
   - If both are needed, repeat flags: `-c books -c notes` (never `books,notes`).
   - If the user says "in my old notes", add `-c archive`.
   - For what was said at the table, follow `ttrpg-session-ingest` with
     `-c transcripts` or `.agents/bin/session-ingest grep`. Cite the speaker
     and time. Keep table speech separate from campaign truth.

2. **Optionally scout frontmatter when the request is broad.**
   - For active notes and books, use `vault_frontmatter` if exposed or
     `.agents/bin/vault-frontmatter` to scout tags, `type`,
     `status`, `source`, `book`, `section`, `page_start`, `system`/`systems`.
   - Good: "horror advice in Heroes of Horror", "draft session prep notes",
     "what kinds of material does this book contain?"
   - Skip it for exact proper nouns, named items/NPCs/chapters, or canonical
     mechanics. Missing tags/frontmatter is never proof of absence.

3. **Pick the cheapest qmd mode that works.**
   - Proper noun ("Vecna", "Dunemark") → `.agents/bin/qmd search` (BM25).
   - Fuzzy / conceptual ("a scene where someone is interrogated") → `.agents/bin/qmd query`
     (hybrid expansion/vector/rerank).
   - Last-resort conceptual → `.agents/bin/qmd vsearch`.

4. **Run it.** Take the top 3–5 hits, then `.agents/bin/qmd get` each to see surroundings
   before summarizing or quoting. **Never** quote a chunk without reading the full context —
   you'll misattribute or miss a critical preceding sentence.

5. **Report back** with:
   - For each hit: title, source (book name + chapter, or notes path),
     2–3 sentence summary in your own words.
   - Doc IDs so the user can `.agents/bin/qmd get` themselves.
   - Brief offer of follow-ups: "Want me to pull the full passage?", "Want me
     to summarize the chapter?", "Want a related search?"

6. **If there are no hits worth showing**, say so plainly. Suggest:
   - Different keywords (the user knows their own books better).
   - Re-running with a different mode (`search` BM25 ↔ `query` hybrid).
   - That the relevant book may not be ingested yet (load `ttrpg-import-book-pdf`).

**Don't fabricate.** "I don't see this in your library" is a valid answer.

User input: $@
