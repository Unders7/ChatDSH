# tools

Scripts kept beside the plugin. They are not part of the package (`files` in `package.json` does not list
this directory) and nothing at runtime depends on them.

## Build and notices

- `gen-notices.mjs` — regenerates `THIRD_PARTY_NOTICES.md` from the vendor bundle's esbuild metafile, so the
  notices list what `client.js` actually carries. Run it after a dependency change:

  ```bash
  node tools/gen-notices.mjs
  node tools/gen-notices.mjs --metafile <path>   # reuse a metafile from `esbuild ... --metafile=<path>`
  ```

- `build-probe.mjs` — bundles `probe-official.js` into `probe-official.cjs` at the package root (git-ignored)
  with the esbuild binary.

## Probes

`probe-official.js` exposes the stock OpenUI library, its prompt and its prompt options
(`officialLibrary`, `officialPrompt`, `officialPromptOptions`), so a probe can compare the plugin's own build
against the unmodified one.

`compare-prompt.cjs`, `examples-audit.cjs`, `prompt-audit.cjs`, `inspect-lib.cjs` and `parse-zwsp.cjs` were
written against the earlier `vendor-entry.js`, which exported `openuiLibrary` and `openuiPromptOptions`
directly. The entry now exports `openuiChatLibrary`, `legacyOpenuiLibrary()` and `openuiChatPromptOptions`,
so these five no longer run as written. They are kept for reference and were not updated.
