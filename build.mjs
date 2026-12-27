/**
 * Build the browser half of `dshbetterchat` (ChatDSH).
 *
 * `client.src.js` is the hand-written plugin; it contains two markers that this
 * script replaces:
 *
 *   /* __OPENUI_VENDOR__ *\/   the OpenUI renderer + component library, Common
 *                              JS compiled into the module factory so its
 *                              `require("react")` resolves against the host's
 *                              own React instance
 *   /* __OPENUI_CSS__ *\/      the library stylesheet as a string, rendered as
 *                              a <style> element by the panel
 *
 * Output: `client.js`, the file `package.json` exports as `./client`.
 *
 * React and React DOM are resolved by the host's `dsh-client-ui-react` row and
 * stay external: the renderer and the component library (Radix primitives
 * included) must draw into the host's own React tree. Bundling either one here
 * would mix React versions (a React DOM 18 copy against a React 19 host reads
 * the removed `ReactCurrentBatchConfig`).
 */
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/** Resolve a file inside an installed package from its manifest exports. */
function resolveExport(specifier) {
  return require.resolve(specifier)
}

/**
 * Compile the OpenUI vendor bundle to a CommonJS string.
 *
 * Under a confined sandbox the esbuild JavaScript API cannot spawn its service
 * process (EPERM on piped stdio). In that environment run the esbuild CLI first
 * (`esbuild <args> --outfile=vendor.bundle.cjs`) and then `node build.mjs
 * --assemble`, which reuses that file.
 */
async function buildVendor() {
  if (process.argv.includes('--assemble')) {
    return readFile(join(root, 'vendor.bundle.cjs'), 'utf8')
  }
  const result = await build({
    entryPoints: [join(root, 'vendor-entry.js')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    legalComments: 'eof',
    // React and React DOM are supplied by the host's `@deepseek-ai/dsh-client-ui-react`
    // row. Bundling either one here mixes React versions: the host is React 19, and a
    // bundled React DOM 18 reads `ReactCurrentBatchConfig`, which React 19 no longer
    // exposes.
    external: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-native',
      '@modelcontextprotocol/sdk',
    ],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
  })
  const output = result.outputFiles?.[0]
  if (output === undefined) throw new Error('esbuild produced no vendor output')
  return output.text
}

/** Read the component-library stylesheet shipped with @openuidev/react-ui. */
async function readStyles() {
  const path = resolveExport('@openuidev/react-ui/components.css')
  return readFile(path, 'utf8')
}

/**
 * Read KaTeX's stylesheet with its woff2 faces inlined as data URLs. The
 * plugin is one module served from the Host, so there is no asset route the
 * stylesheet could point at; only the woff2 source of each face is kept.
 */
async function readKatexStyles() {
  const path = resolveExport('katex/dist/katex.min.css')
  const fonts = join(dirname(path), 'fonts')
  const css = await readFile(path, 'utf8')
  const faces = [...css.matchAll(/url\(fonts\/([\w-]+\.woff2)\) format\("woff2"\)(?:,url\(fonts\/[\w-]+\.woff\) format\("woff"\))?(?:,url\(fonts\/[\w-]+\.ttf\) format\("truetype"\))?/g)]
  const data = new Map()
  for (const face of faces) {
    const name = face[1]
    if (!data.has(name)) data.set(name, (await readFile(join(fonts, name))).toString('base64'))
  }
  return css.replace(
    /url\(fonts\/([\w-]+\.woff2)\) format\("woff2"\)(?:,url\(fonts\/[\w-]+\.woff\) format\("woff"\))?(?:,url\(fonts\/[\w-]+\.ttf\) format\("truetype"\))?/g,
    (whole, name) => `url(data:font/woff2;base64,${data.get(name) ?? ''}) format("woff2")`,
  )
}

/**
 * Wrap compiled CommonJS as a function that runs inside the plugin factory.
 * The body is compiled and evaluated on its first call (`openui()`), so
 * starting the app does not pay for the renderer until Chat is first opened.
 */
function wrapVendor(code) {
  return [
    '/* OpenUI renderer + component library (vendored; see build.mjs).',
    '   Evaluated once, on first use. */',
    'let openuiModule',
    'function openui() {',
    '  if (openuiModule !== undefined) return openuiModule',
    '  const module = { exports: {} }',
    '  const exports = module.exports',
    code,
    '  openuiModule = module.exports',
    '  return openuiModule',
    '}',
  ].join('\n')
}

/** Inline a stylesheet as a JS string constant. */
function wrapStyles(name, label, css) {
  return `/* ${label} (vendored; see build.mjs). */\nconst ${name} = ${JSON.stringify(css)}`
}

const source = await readFile(join(root, 'client.src.js'), 'utf8')
if (!source.includes('/* __OPENUI_VENDOR__ */') || !source.includes('/* __OPENUI_CSS__ */')
  || !source.includes('/* __KATEX_CSS__ */')) {
  throw new Error('client.src.js is missing the __OPENUI_VENDOR__ / __OPENUI_CSS__ / __KATEX_CSS__ markers')
}

const [vendor, css, katexCss] = await Promise.all([buildVendor(), readStyles(), readKatexStyles()])
const output = source
  .replace('/* __OPENUI_VENDOR__ */', () => wrapVendor(vendor))
  .replace('/* __OPENUI_CSS__ */', () => wrapStyles('OPENUI_CSS', 'OpenUI stylesheet', css))
  .replace('/* __KATEX_CSS__ */', () => wrapStyles('KATEX_CSS', 'KaTeX stylesheet', katexCss))

await writeFile(join(root, 'client.js'), output, 'utf8')

const kb = bytes => `${(bytes / 1024).toFixed(1)} KB`
console.log(`vendor ${kb(vendor.length)} · css ${kb(css.length)} · katex ${kb(katexCss.length)} · client.js ${kb(output.length)}`)
