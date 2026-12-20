# Image generation and offline placement

For explicit image requests, first check whether the active harness exposes
a subscription-backed generator. Prefer it unless the user chooses another
route. In Codex, look for `image_gen.imagegen` and check for ChatGPT sign-in.
[Plan usage limits](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)
can apply. Never silently retry with the metered API.

The richer prompting and adoption workflow lives in
`.agents/skills/ttrpg-create-image-gen/SKILL.md`. This README covers only the tool
surface and tests.

## Requirements

- Use Node.js 24+ as required by the harness. The CLI uses built-in Node
  modules and `fetch`. The pi extension uses pi's schema adapter.
- Only the paid API path requires `OPENAI_API_KEY` in the project `.env` or
  shell. Offline placement and dry runs require no API key.

## Native result

After generation, inspect the selected file. Place it using its actual path,
tool name and exact submitted prompt from the repository root.

```bash
.agents/bin/generate-image --native-file "$image" --native-tool image_gen.imagegen \
  --subject "$prompt" --title "The Drowned Bell" --slug drowned-bell
```

The two native arguments select offline placement. The tool copies the source
unmodified and writes the paired note using a fresh filename. Either argument
alone is an error. Add `--dry-run` to inspect the header and preview paths.
This checks the file signature. Open the image to verify that it decodes.
The helper records `provider: native`, the tool name and the file format.
It reads PNG dimensions from the header. Supply other observed values if
available. Unknowns stay `unknown`, regardless of API environment settings.
The note uses `native_generation` rather than claiming an API request.
For manual placement see the [image skill](../../skills/ttrpg-create-image-gen/SKILL.md).

## Explicit API generation

Pi's `generate_image` tool and `.agents/bin/generate-image` call the same paid
OpenAI Images API when neither native argument is supplied.

From the repository root, preview a request without calling the API or
writing an image or note.

```bash
.agents/bin/generate-image --dry-run --subject "Ink sketch of a mossy toll bridge"
```

The CLI and pi show the route, effective model, size, quality and format
alongside the image path, note path and Markdown embed. Verify the preview
before removing `--dry-run`. Only proceed with user authorization for API
generation. The real request produces a fresh filename. Existing `.env`
overrides can still select
[retired GPT Image 1](https://developers.openai.com/api/docs/models/gpt-image-1).
Change that setting or explicitly select [GPT Image 2.6 Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst)
for API generation.
Use kebab-case flags such as `--output-format` for the parameters below.
Use `--subject="$prompt"` for a prompt beginning with `--`. The CLI
rejects extra positional arguments and missing option values. Pass the
exact camelCase keys to pi and a boolean for `dryRun`.

For the [older GPT Image 2 model and its snapshot](https://developers.openai.com/api/reference/resources/images/methods/generate),
the default is `high` when no quality was specified. These models accept
`auto`, `low`, `medium` or `high`. If your environment sets `max` or `xhigh`,
override it with e.g. `--model gpt-image-2 --quality high`. An incompatible
quality is rejected before the request.

## Tool parameters

The shared parameter definitions live in `spec.mjs`. Model, size, quality and
format defaults in the table apply only to API generation.

| Param | Type | Default | Notes |
|---|---|---|---|
| `subject` | string (required) | — | Full image prompt. |
| `nativeFile` | string | — | Local PNG, JPEG or WebP output. Requires `nativeTool`. |
| `nativeTool` | string | — | Native generator name. Requires `nativeFile`. |
| `title` | string | derived from prompt | Title used in the asset note. |
| `slug` | string | derived from title/prompt | Filename slug base. |
| `dest` | string | env `TTRPG_IMAGE_OUTPUT_DIR` or `vault/notes/images` | Must resolve under `vault/notes/images`. |
| `model` | string | env `TTRPG_IMAGE_MODEL` or `gpt-image-2.6-sunburst` | OpenAI image model. |
| `size` | string | env `TTRPG_IMAGE_SIZE` or `1024x1024` | e.g. `1024x1024`, `1536x1024`, `1024x1536`. |
| `quality` | string | env `TTRPG_IMAGE_QUALITY` or `max` | Sunburst supports `auto`, `low`, `medium`, `high`, `xhigh` and `max`. |
| `outputFormat` | enum | env `TTRPG_IMAGE_OUTPUT_FORMAT` or `png` | `png`, `jpeg`, or `webp`. |
| `dryRun` | boolean | `false` | Plan paths and metadata without calling OpenAI or writing files. |

The pi tool returns two fields.

- `content[0].text` — `route: ...\nimage: ...\nnote: ...\nembed: ...`
- `details` — `{ dryRun, imagePath, notePath, markdownEmbed, created, request, response }`

## Output

The two files share the same stem. The image extension follows `outputFormat`.

```text
vault/notes/images/<slug>-<8-hex>.<png|jpeg|webp>
vault/notes/images/<slug>-<8-hex>.md
```

The asset note includes these details.

- Obsidian frontmatter (`type: handout`, `source: agent`, `created`, `tags`,
  `status: draft`, `asset_kind: image`, plus model/size/quality/output_format).
- An Obsidian image embed.
- The exact prompt.
- Generation parameters as fenced JSON.
- Sanitized response metadata (`created`, `revised_prompt`, `usage`) if returned.
- `## Adoption Notes`, `## Connections`, `## Sources` sections.

The tool never stores the API key or raw base64 in the Markdown note.

If the note cannot be saved after a paid generation, the image stays on
disk and the error identifies both paths. Repair the note manually using
the original prompt and request metadata. Do not repeat the API call.
Failed native placement leaves the selected source intact.

## Tests

Run the local tests without a live API call.

```bash
node --test .agents/cli/image-gen/*.test.js
```

The suite covers offline placement, missing input, metadata and API isolation,
as well as filename planning, destination checks, dotenv parsing and dry runs.

## Implementation notes

- `.pi/extensions/image-gen/index.ts` registers the tool. `cli.mjs` dispatches
  the launcher arguments. Both call `generateImage` in `image-gen.js`.
- The API request uses `POST /v1/images/generations` with `n: 1` and
  `output_format`. The response handler reads `data[0].b64_json` or retrieves
  the returned `data[0].url`.
- `findProjectRoot()` honors `TTRPG_ROOT` (used in tests) and otherwise walks
  upward looking for `.agents/cli/image-gen` or a `.git` + `.env.example`
  pair.

## Don't

- Only generate on an explicit request. Obtain approval for a paid fallback.
- Don't request real-person likenesses or copyrighted/branded characters.
- Don't put generated assets outside `vault/notes/images/`.
- Don't store secrets or raw base64 in asset notes.
