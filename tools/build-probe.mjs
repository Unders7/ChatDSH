import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

/**
 * The esbuild binary the esbuild package installs for this platform and
 * architecture, or null when that optional dependency is not installed.
 * @returns the binary's path, or null.
 */
function esbuildBinary() {
  const name = process.platform === 'win32' ? 'esbuild.exe' : 'esbuild'
  const binary = join(root, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`, name)
  return existsSync(binary) ? binary : null
}

const binary = esbuildBinary()
if (binary === null) {
  console.error(`No esbuild binary for ${process.platform}-${process.arch} under node_modules/@esbuild; run npm install.`)
  process.exit(1)
}

const args = [
  join(here, 'probe-official.js'),
  '--bundle',
  '--minify',
  '--format=cjs',
  '--platform=browser',
  '--target=es2022',
  '--external:react',
  '--external:react-native',
  '--external:@modelcontextprotocol/sdk',
  '--define:process.env.NODE_ENV="production"',
  '--legal-comments=none',
  `--outfile=${join(root, 'probe-official.cjs')}`,
]
const result = spawnSync(binary, args, { stdio: 'inherit' })
process.exit(result.status ?? 1)
