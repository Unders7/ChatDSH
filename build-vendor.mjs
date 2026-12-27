/**
 * Rebuild `vendor.bundle.cjs` with the esbuild binary.
 *
 * `build.mjs` drives esbuild's JavaScript API, which spawns a service process
 * over pipes — blocked under the confined sandbox. Running the binary with
 * `stdio: 'inherit'` needs no pipes, so this is the offline equivalent:
 *
 *     node build-vendor.mjs && node build.mjs --assemble
 *
 * Run it from the package root: the entry and the output are relative to it.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

/**
 * The esbuild binary the esbuild package installs for this platform and
 * architecture, or null when that optional dependency is not installed.
 * @returns the binary's path, or null.
 */
function esbuildBinary() {
  const directory = join(root, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`)
  // The Windows package puts esbuild.exe at its root; the Unix packages put
  // the executable under bin/. Accept both layouts so the script is portable.
  const candidates = process.platform === 'win32'
    ? [join(directory, 'esbuild.exe')]
    : [join(directory, 'bin', 'esbuild'), join(directory, 'esbuild')]
  return candidates.find(candidate => existsSync(candidate)) ?? null
}

const binary = esbuildBinary()
if (binary === null) {
  console.error(`No esbuild binary for ${process.platform}-${process.arch} under node_modules/@esbuild; run npm install.`)
  process.exit(1)
}

const args = [
  'vendor-entry.js',
  '--bundle',
  '--minify',
  '--format=cjs',
  '--platform=browser',
  '--target=es2022',
  '--external:react',
  '--external:react-dom',
  '--external:react-dom/client',
  '--external:react/jsx-runtime',
  '--external:react/jsx-dev-runtime',
  '--external:react-native',
  '--external:@modelcontextprotocol/sdk',
  '--define:process.env.NODE_ENV="production"',
  '--legal-comments=eof',
  '--outfile=vendor.bundle.cjs',
]
const result = spawnSync(binary, args, { stdio: 'inherit' })
process.exit(result.status ?? 1)
