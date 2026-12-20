# /readaloud

Write boxed text for the user to read at the table. Follow the voice and
length conventions in the `ttrpg-create-readaloud` skill (concrete sensory detail,
present tense second person, ends on a hook, no mechanics inside the boxed
text).

1. **Get the scene.** If the user gave you context ("the players approach
   the witch's hut at dusk"), use it. If not, ask one focused question — what
   is the scene, and what's the dramatic purpose?

2. **Check the local library.** Load `ttrpg-vault-navigation` and
   `ttrpg-library-search` before using local sources. For a known location
   or NPC, run `.agents/bin/qmd search "<name>" -c notes` and read relevant
   results with `.agents/bin/qmd get <doc-id>`. Reuse concrete details
   such as the inn's fireplace or the river's colour.

3. **Write the passage.** 60–120 words for normal scenes, up to 200 for
   dramatic reveals. Three senses minimum. End on a hook.

4. **Add DM notes underneath.** Mechanics, hooks, tactical notes — anything
   the user needs but can't read aloud.

5. **Save it** if it's reusable. Read/use `ttrpg-vault-authoring` first:
   - Reusable scene → usually `vault/notes/readalouds/<slug>.md`, unless the existing vault suggests a better folder.
   - Session-specific → use the existing prep note or a `type: prep` note
     in `vault/notes/campaign/arcs/<arc>/`. Reserve `vault/notes/sessions/`
     for records of played sessions via `ttrpg-session-chronicle`.
   - Throwaway / one-off → just paste it back to the user, no save.

   Default to saving reusable scene prompts unless the user explicitly says not to. Add wikilinks to related locations/NPCs and a `## Connections` section when saved.

6. **Offer one revision pass.** "Want it longer / shorter / more uncanny / less
   purple?" Don't iterate forever — one offer, then move on.

User input: $@
