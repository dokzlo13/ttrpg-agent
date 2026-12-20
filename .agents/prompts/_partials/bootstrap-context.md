# Bootstrap domain context

This fragment supports the canonical `/bootstrap` prompt on all harnesses.
Use `.agents/harness bootstrap` for prerequisite checks and setup. Explain
only the features relevant to the user's request. Work through unresolved
choices one at a time and preserve earlier decisions.

## Configuration

Use `.env.example` for supported keys and defaults. Bootstrap creates a missing
`.env`. Preserve existing settings and comments. Apply approved non-secret
changes with precise edits using simple `KEY=value` syntax. The launchers
parse this file without shell expansion. Values set in the file can override
inherited values. Never run `source .env`, print the environment, or request
a key, password or recording URL containing credentials for a setup test.
Have the user store credentials locally. Keep `.env` private and untracked.

### Marker

Leave `TTRPG_MARKER_DEVICE=auto` and batch sizes blank unless the user
wants local tuning. On CUDA, an initial batch preset for layout, detection,
recognition and table recognition is 8/8/128/8. With limited VRAM, try
4/4/64/4 or the automatic sizes. On Apple Silicon use MPS when supported.
CPU is also an option.

### OpenAI-backed features

Explain the costs before enabling metered work. `OPENAI_API_KEY` enables
paid Images API generation, book follow-ons and the language-model stages of
session processing. Local Marker extraction works without the key.

- For `TTRPG_MARKER_LLM_MODE`, `no` uses local extraction. `images-only`
  adds captions. `text-only` adds text cleanup. `all` does both. Text
  cleanup can involve many requests. The book CLI can emit metered follow-ons
  even with Marker LLM mode set to `no`.
- Prefer subscription-backed native generation when the current harness and
  account support it. Native file placement needs no key. The project's
  generator uses the metered API unless given a native file or a dry run.
  Use `ttrpg-create-image-gen` and never generate just to test setup.
- For recorded sessions, explain the local Craig transcription runtime and
  the separate post-processing stages. Use `ttrpg-session-ingest` for
  actual recordings. Keep per-recording credentials out of `.env`.

### Optional integrations

- **Foundry VTT.** Follow `ttrpg-foundry-mcp` if live access is requested.
  Use a dedicated Assistant GM and the configured HTTPS endpoint. A
  connection test authenticates a real user, so keep it out of active play.
- **Web research.** Check which tools the current harness exposes. For pi,
  `.agents/bin/pi` loads the project's environment before launch. Configure
  only the local keys the selected provider needs. Existing shell credentials
  can stay in the shell.

## Optional data sources

Load `ttrpg-vault-navigation` before using the vault, imports or qmd.
`vault/` is the Obsidian workspace. Normal table prep belongs in
`vault/notes/`. Ingested books and rendered transcripts have their own
writers. The default qmd collections are `books` and `notes`. Request
`archive` and `transcripts` explicitly when needed.

### Existing Obsidian vault

The user can stage an existing vault under `imports/source-vault/` as a
read-only archive. Keep `.git`, `.obsidian`, trash and caches out of the
copy by default. Never overwrite an existing archive. Use
`ttrpg-import-archive-vault` for selected promotions into active notes.

### 5etools

Explain that mirrors can contain unofficial or copyrighted material. Use
only content the user is allowed to use. Check the existing pin with
`.agents/harness vendor status`. If authorized, provision the pinned
mirror with `.agents/harness vendor sync 5etools`. Preserve local changes
and report checkout conflicts. A routine setup does not move the pin.

### Books

The user can put owned or permitted PDFs in `imports/books/`. Adding
files and running the ingest are separate decisions. For requested
ingests use `ttrpg-import-book-pdf` and process selected PDFs sequentially
unless instructed otherwise. Follow the CLI's ordered `next_steps`,
including its decision about metered stages, and report any warnings.
