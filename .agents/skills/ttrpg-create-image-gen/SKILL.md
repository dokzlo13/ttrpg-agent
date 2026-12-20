---
name: ttrpg-create-image-gen
description: |
  Generate an illustration on explicit request. Prefer native generation
  included in the user's subscription. Save each selected image with its
  Markdown asset note under vault/notes/images/.
---

# ttrpg-create-image-gen

## Choose the route before generating

1. Confirm the request is for an image. A request to check capabilities,
   discuss a composition, prepare a prompt or plan paths needs no generation.
2. Honour the user's explicit route. Otherwise check the tools actually
   available in this session and the account mode backing the generator.
   Prefer the harness's subscription-backed tool when available.
3. In Codex look for `image_gen.imagegen` (the `image_gen` tool). Check
   `.agents/bin/codex login status` for ChatGPT sign-in when needed. Use the
   native `imagegen` skill when available. API-key sign-in can be billed
   separately. Tool presence alone cannot establish entitlement, remaining
   credits, the exact model or price. Plan usage limits can still apply.
4. Pi's project tool `generate_image` and `.agents/bin/generate-image` share
   one OpenAI Images API client. A normal generation through either spends
   API credits even when the harness itself uses a subscription.
   `OPENAI_API_KEY` being set does not authorize spending. If native
   generation fails, is unavailable or has uncertain billing, report that
   and offer the metered route. Use it only when requested or approved.
   Never regenerate just to obtain a different file location or metadata.

## Prepare a table-ready prompt

Keep the user's constraints. Fill minor gaps using the intended purpose.

- For an NPC or token, choose a clear silhouette and readable face with
  enough space for cropping. For a monster, include the full body and scale.
- For a location, establish the viewpoint, light, palette and visible clues.
  For a handout, keep player-facing details legible and avoid GM secrets.
- Follow the project's preference for original characters. Avoid real-person
  likenesses and branded characters in campaign art.
- Include the medium, framing, materials and exclusions. Ask for no extra
  lettering or watermark. Quote any required text exactly.
- For edits, inspect the source first, state what must remain unchanged
  and follow the current tool's reference-image rules.

## Place a native result

Inspect the result, including text and transparency if requested. Use the
specific returned file. Codex may save it under
`$CODEX_HOME/generated_images/`. Other tools may expose an attachment
or image bytes. Save the selected output locally using the harness's
supported mechanism before placement. Do not select files by recency
or copy private download links into a note.

Use `ttrpg-vault-navigation` before working in the vault. From the repository
root, place the selected file with the exact prompt you submitted. Set
`native_tool` to the actual tool name.

```bash
.agents/bin/generate-image --native-file "$image" --native-tool "$native_tool" \
  --subject="$prompt" --title "The Drowned Bell" --slug drowned-bell
```

This command copies the local file and writes its companion note offline.
Both native arguments are required together. Use `--dry-run` to preview
without writing. PNG dimensions come from the file. For JPEG or WebP use
`--size WIDTHxHEIGHT` when measured. Pass `--model` or `--quality` only if
known from the native result. Missing values stay `unknown`. Record any
additional relevant details such as an edit reference, transparency request,
or revised prompt in the note after checking them. Do not invent a model,
usage or API response.

### Manual placement

When placing by hand, follow the same contract. Copy the file to
`vault/notes/images/<ascii-slug>-<8-hex>.<png|jpeg|webp>` and create the
adjacent `<ascii-slug>-<8-hex>.md`. Choose a fresh suffix for a new version.
Use the actual file format and keep the original output intact.

- Frontmatter includes `type: handout`, `source: agent`, the creation date,
  `tags: [campaign, image-generation, asset]`, `status: draft`,
  `asset_kind: image`, `image_file` (basename), `provider: native`,
  `native_tool`, `model`, `size`, `quality` and `output_format`.
- Include a title, a relative Markdown embed like
  `![The Drowned Bell](drowned-bell-a1b2c3d4.png)`, and `## Prompt` with
  the exact submitted text.
- In `## Generation Parameters`, record the tool, known parameters and output
  filenames as fenced JSON. In `## Generation Result`, include only safe
  response metadata, or `{}` if none was returned. Omit credentials, local
  private paths, signed URLs and base64.
- Include `## Adoption Notes`, `## Connections` and `## Sources`. Name the
  actual generator in Sources. Add relevant body wikilinks when known.

## Explicit API generation

Use the project CLI below or pi's `generate_image({subject: prompt})`.
Without the native arguments, removing `--dry-run` makes a paid request.
The client writes the same image and sidecar pair with API provenance.

```bash
.agents/bin/generate-image --dry-run --subject="$prompt"
```

The client reads `OPENAI_API_KEY` and `TTRPG_IMAGE_*`. An explicit model
overrides the configured model. Fresh defaults are `gpt-image-2.6-sunburst`,
`1024x1024`, `max` quality and PNG. Check the preview's route, model,
size, quality and format before spending. When choosing the older
`gpt-image-2`, pass `--quality high` if the environment selects `max`.
Existing overrides can reference
retired models. See the [tool README](../../cli/image-gen/README.md) for
flags and the [OpenAI Image API](https://developers.openai.com/api/docs/guides/image-generation)
for supported options.

## Verify and report

Check both files exist, that the embed resolves and the prompt and metadata
describe the selected result. Report the route, prompt, image path, note
path and embed. Flag any incomplete placement. For requested adoption use
`ttrpg-vault-authoring`, link from a writable active note and add a reciprocal
wikilink under Connections. Leave frozen session records alone. Use
`.agents/bin/qmd update` when index maintenance is in scope. Never commit
images or vault notes.
