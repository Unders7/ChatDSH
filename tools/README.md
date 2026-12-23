# tools

Scripts kept beside the plugin. They are not part of the package (`files` in `package.json` does not list
this directory) and nothing at runtime depends on them.

- `gen-notices.mjs` — regenerates `THIRD_PARTY_NOTICES.md` from the vendor bundle's esbuild metafile, so the
  notices list what `client.js` actually carries. Run it after a dependency change:

  ```bash
  node tools/gen-notices.mjs
  node tools/gen-notices.mjs --metafile <path>   # reuse a metafile from `esbuild ... --metafile=<path>`
  ```

- `licenses/OFL-1.1.txt` — the SIL Open Font License text `gen-notices.mjs` embeds for the KaTeX fonts.
