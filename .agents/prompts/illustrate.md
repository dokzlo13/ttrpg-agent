# /illustrate

Follow `ttrpg-create-image-gen` for explicit image requests. For a capability
check or a request for prompt text, stop before generation.

1. Check the current harness's tools and account mode. Prefer a native generator
   included in the user's subscription unless the user chose another route.
   In Codex, look for `image_gen.imagegen` and ChatGPT sign-in.
2. Build the final prompt with subject, purpose, setting, composition, light,
   style and concrete constraints. Respect the user's existing details.
3. For native output, inspect the result and use `ttrpg-vault-navigation`.
   Place the selected file and required Markdown note together under
   `vault/notes/images/` using the skill's offline `--native-file` and
   `--native-tool` instructions or its manual procedure.
4. Pi's `generate_image` and `.agents/bin/generate-image` invoke the same
   metered API when used for generation. Use that route only if requested
   or approved. If native generation is unavailable, blocked or fails,
   explain the limitation before offering a paid alternative.
5. Verify the pair, report the route, prompt, paths and embed, and follow
   `ttrpg-vault-authoring` for requested adoption. Leave frozen session
   records alone.

User input: $@
