/**
 * Rebuild `vendor.bundle.cjs` with the esbuild binary.
 *
 * `build.mjs` drives esbuild's JavaScript API, which spawns a service process
 * over pipes — blocked under the confined sandbox. Running the binary with
 * `stdio: 'inherit'` needs no pipes, so this is the offline equivalent:
 *
 *     node scripts/build-vendor.mjs && node build.mjs --assemble
 */
import { spawnSync } from 'node:child_process'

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
  '--legal-comments=none',
  '--outfile=vendor.bundle.cjs',
]
const result = spawnSync('node_modules/@esbuild/win32-x64/esbuild.exe', args, { stdio: 'inherit' })
process.exit(result.status ?? 1)
