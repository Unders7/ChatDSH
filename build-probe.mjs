import { spawnSync } from 'node:child_process'

const result = spawnSync(
  'node_modules/@esbuild/win32-x64/esbuild.exe',
  [
    'probe-official.js',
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
    '--outfile=probe-official.cjs',
  ],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)
