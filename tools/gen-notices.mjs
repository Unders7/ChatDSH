/**
 * Generate `THIRD_PARTY_NOTICES.md` for the third-party code compiled into `client.js`.
 *
 *   node tools/gen-notices.mjs                     bundle `vendor-entry.js` in memory and read its metafile
 *   node tools/gen-notices.mjs --metafile <path>   reuse a metafile written by `esbuild ... --metafile=<path>`
 *
 * The notices describe what the bundle actually carries: the input list comes
 * from esbuild's metafile, not from the manifest. React and React DOM stay
 * external (the host supplies them) and do not appear.
 *
 * `build.mjs` also inlines KaTeX's woff2 fonts into `client.js` as data URLs.
 * They ship inside the KaTeX package but are not covered by its MIT license,
 * so each font's own notice (read from its `name` table) and the SIL Open Font
 * License text are listed as well.
 */
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = join(root, 'THIRD_PARTY_NOTICES.md')
const oflTextFile = join(root, 'tools', 'licenses', 'OFL-1.1.txt')

/** Keep in step with `buildVendor()` in `build.mjs`. */
const vendorBuild = {
  entryPoints: [join(root, 'vendor-entry.js')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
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
}

/** Text that identifies a license when a package declares none. 0BSD before ISC: its grant reads alike. */
const SIGNATURES = {
  '0BSD': /Zero-Clause BSD|0BSD/i,
  'MIT': /Permission is hereby granted, free of charge/i,
  'ISC': /Permission to use, copy, modify, and\/or distribute this software/i,
  'Apache-2.0': /Apache License/i,
  'BSD-3-Clause': /Neither the name of/i,
  'BSD-2-Clause': /Redistribution and use in source and binary forms/i,
}

/**
 * A copyright notice: a line that opens with the word, or one that names a
 * year. The sentence in a license body that mentions "the above copyright
 * notice" starts with something else and is not one.
 */
const COPYRIGHT = /^\s*copyright\b|^\s*(?:\(c\)|©)\s*\d{4}|copyright\s*(?:\(c\)|©)\s*\d{4}/i
const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\..*)?$/i
const README_FILE = /^readme(\..*)?$/i

/** Every input file of the vendor bundle, as paths relative to the package root. */
async function bundleInputs() {
  const flag = process.argv.indexOf('--metafile')
  if (flag !== -1) {
    const file = process.argv[flag + 1]
    if (file === undefined) throw new Error('--metafile needs a path')
    const metafile = JSON.parse(await readFile(resolve(file), 'utf8'))
    return Object.keys(metafile.inputs)
  }
  const { build } = await import('esbuild')
  const result = await build({ ...vendorBuild, absWorkingDir: root, metafile: true })
  return Object.keys(result.metafile.inputs)
}

/** The package an input file belongs to, or null for the plugin's own files. */
function packageOf(input) {
  const marker = 'node_modules/'
  const at = input.lastIndexOf(marker)
  if (at === -1) return null
  const parts = input.slice(at + marker.length).split('/')
  const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]
  return { name, dir: join(root, 'node_modules', name) }
}

/** The text of the files in one directory whose names match, in directory order. */
async function matchingFiles(dir, wanted) {
  let names
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const files = []
  for (const name of names) {
    if (!wanted.test(name)) continue
    if (!(await stat(join(dir, name)).catch(() => null))?.isFile()) continue
    files.push({ name, text: await readFile(join(dir, name), 'utf8') })
  }
  return files
}

/** The license file that best matches the declared license, or null when the package ships none. */
function bestLicenseFile(files, id) {
  let best = null
  let bestScore = -1
  for (const file of files) {
    let score = 0
    if (SIGNATURES[id]?.test(file.text)) score += 2
    if (/^licen[cs]e(\.md|\.txt)?$/i.test(file.name)) score += 1
    if (score > bestScore) {
      best = file
      bestScore = score
    }
  }
  return best
}

function declaredLicense(manifest) {
  const raw = typeof manifest.license === 'string'
    ? manifest.license
    : typeof manifest.license?.type === 'string'
      ? manifest.license.type
      : Array.isArray(manifest.licenses)
        ? manifest.licenses[0]?.type
        : undefined
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
}

function licenseId(manifest, licenseText) {
  const declared = declaredLicense(manifest)
  if (declared !== null) return declared
  if (licenseText === null) return '(not declared)'
  for (const [id, signature] of Object.entries(SIGNATURES)) {
    if (signature.test(licenseText)) return id
  }
  return '(see license text)'
}

/** The copyright notices in a text, each joined onto one line. */
function copyrightLines(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const found = []
  for (let at = 0; at < lines.length && found.length < 3; at += 1) {
    if (!COPYRIGHT.test(lines[at])) continue
    let line = lines[at].trim()
    let next = at + 1
    while (next < lines.length && /^\s{2,}\S/.test(lines[next]) && !COPYRIGHT.test(lines[next]) && line.length < 120) {
      line += ` ${lines[next].trim()}`
      next += 1
    }
    found.push(line.replace(/\s+/g, ' '))
    at = next - 1
  }
  return found
}

/** The license text without its copyright notices, so one body serves every holder in a group. */
function licenseBody(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const kept = []
  for (let at = 0; at < lines.length; at += 1) {
    if (COPYRIGHT.test(lines[at])) {
      let next = at + 1
      while (next < lines.length && /^\s{2,}\S/.test(lines[next]) && !COPYRIGHT.test(lines[next])) next += 1
      // "All rights reserved." belongs to the notice it follows.
      if (/^\s*all rights reserved\.?\s*$/i.test(lines[next] ?? '')) next += 1
      at = next - 1
      continue
    }
    kept.push(lines[at])
  }
  return kept.join('\n').replace(/^\s*\n+/, '').replace(/\n{3,}/g, '\n\n').trim()
}

function people(value) {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value]
  const names = []
  for (const person of list) {
    const raw = typeof person === 'string' ? person : person?.name
    const name = typeof raw === 'string' ? raw.replace(/\s*<[^>]*>/g, '').replace(/\s*\([^)]*\)/g, '').trim() : ''
    if (typeof name === 'string' && name !== '' && !names.includes(name)) names.push(name)
  }
  return names
}

function repositoryUrl(manifest) {
  const raw = typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url
  if (typeof raw !== 'string') return null
  const url = raw.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://').replace(/^ssh:\/\/git@/, 'https://')
  return /^https?:\/\//.test(url) ? url : null
}

/** Everything one bundled package contributes to the notices. */
async function describePackage(dir) {
  const manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  const licenseFiles = await matchingFiles(dir, LICENSE_FILE)
  const preliminary = declaredLicense(manifest)
  const file = bestLicenseFile(licenseFiles, preliminary ?? '')
  let notices = file === null ? [] : copyrightLines(file.text)
  let fromReadme = false
  if (notices.length === 0) {
    // Some tarballs ship the notice only in the README.
    for (const readme of await matchingFiles(dir, README_FILE)) {
      const lines = copyrightLines(readme.text)
      if (lines.length > 0) {
        notices = lines
        fromReadme = true
        break
      }
    }
  }
  const id = licenseId(manifest, file?.text ?? null)
  const text = file?.text ?? null
  return {
    name: manifest.name,
    version: manifest.version,
    id,
    notices,
    fromReadme,
    authors: people([manifest.author, ...(Array.isArray(manifest.contributors) ? manifest.contributors : [])]),
    repository: repositoryUrl(manifest),
    body: text === null ? null : id === '(see license text)' ? text.trim() : licenseBody(text),
  }
}

/** Name-table strings of a TrueType font: the English (US) Windows records, else the Mac Roman ones. */
function fontNames(font) {
  const tables = font.readUInt16BE(4)
  let offset = -1
  for (let index = 0; index < tables; index += 1) {
    const record = 12 + index * 16
    if (font.toString('latin1', record, record + 4) === 'name') {
      offset = font.readUInt32BE(record + 8)
      break
    }
  }
  if (offset === -1) throw new Error('the font has no name table')
  const count = font.readUInt16BE(offset + 2)
  const strings = font.readUInt16BE(offset + 4)
  const windows = new Map()
  const macintosh = new Map()
  for (let index = 0; index < count; index += 1) {
    const record = offset + 6 + index * 12
    const platform = font.readUInt16BE(record)
    const language = font.readUInt16BE(record + 4)
    const id = font.readUInt16BE(record + 6)
    const length = font.readUInt16BE(record + 8)
    const start = offset + strings + font.readUInt16BE(record + 10)
    const bytes = font.subarray(start, start + length)
    if (platform === 3 && language === 0x409) windows.set(id, Buffer.from(bytes).swap16().toString('utf16le'))
    else if (platform === 1 && language === 0) macintosh.set(id, bytes.toString('latin1'))
  }
  return new Map([...macintosh, ...windows])
}

/** The woff2 fonts `build.mjs` inlines, with the notice each font's own name table carries. */
async function katexFonts() {
  const cssPath = join(root, 'node_modules', 'katex', 'dist', 'katex.min.css')
  const css = await readFile(cssPath, 'utf8')
  const files = [...new Set([...css.matchAll(/url\(fonts\/([\w-]+\.woff2)\) format\("woff2"\)/g)].map(match => match[1]))].sort()
  const fonts = []
  for (const file of files) {
    const ttf = join(dirname(cssPath), 'fonts', file.replace(/\.woff2$/, '.ttf'))
    const names = fontNames(await readFile(ttf))
    const license = names.get(13) ?? ''
    if (!license.includes('SIL Open Font License, Version 1.1')) {
      throw new Error(`${file}: the name table does not state the SIL Open Font License 1.1`)
    }
    const reserved = /with Reserved Font Name ([^.\n]+)\./.exec(license)?.[1] ?? ''
    fonts.push({
      file,
      reserved,
      copyright: (names.get(0) ?? '').split('\n').map(line => line.trim()).filter(line => line !== ''),
      license,
      shape: license.replace(/with Reserved Font Name [^.\n]+\./, 'with Reserved Font Name <family>.'),
    })
  }
  if (fonts.length === 0) throw new Error('no KaTeX woff2 fonts found in katex.min.css')
  const shapes = new Set(fonts.map(font => font.shape))
  if (shapes.size !== 1) throw new Error('the fonts carry more than one license description; list them one by one')
  return { fonts, license: fonts[0].license }
}

function fence(text) {
  return ['```text', text, '```'].join('\n')
}

const inputs = await bundleInputs()
const dirs = new Set()
for (const input of inputs) {
  const pkg = packageOf(input)
  if (pkg !== null) dirs.add(pkg.dir)
}
const packages = []
for (const dir of dirs) packages.push(await describePackage(dir))
packages.sort((a, b) => a.name.localeCompare(b.name))

const groups = new Map()
for (const pkg of packages) {
  const group = groups.get(pkg.id) ?? { id: pkg.id, entries: [], bodies: new Map() }
  group.entries.push(pkg)
  if (pkg.body !== null) {
    const key = pkg.body.replace(/\s+/g, ' ')
    const seen = group.bodies.get(key) ?? { count: 0, text: pkg.body }
    seen.count += 1
    group.bodies.set(key, seen)
  }
  groups.set(pkg.id, group)
}
const ordered = [...groups.values()].sort((a, b) => b.entries.length - a.entries.length || a.id.localeCompare(b.id))

const { fonts, license: fontLicense } = await katexFonts()
const ofl = (await readFile(oflTextFile, 'utf8')).trim()

const out = []
out.push('# Third-party notices')
out.push('')
out.push('`client.js`, the plugin\'s browser bundle, contains the third-party components listed below. Each is')
out.push('distributed under its own license; the plugin\'s own code is licensed under [`LICENSE`](LICENSE).')
out.push('')
out.push('React and React DOM are not included: the host supplies them at runtime.')
out.push('')
out.push('This file is generated by `tools/gen-notices.mjs` from the bundle\'s esbuild metafile. Do not edit it by')
out.push('hand; regenerate it when a dependency changes.')
out.push('')
out.push('## Summary')
out.push('')
out.push('| License | Components |')
out.push('|---|---|')
for (const group of ordered) out.push(`| ${group.id} | ${group.entries.length} |`)
out.push(`| SIL Open Font License 1.1 | KaTeX fonts (${fonts.length} files) |`)
out.push('')
for (const group of ordered) {
  out.push(`## ${group.id}`)
  out.push('')
  const bodies = [...group.bodies.values()].sort((a, b) => b.count - a.count)
  if (bodies.length === 0) {
    out.push('No package in this group ships its license text.')
  } else {
    out.push(fence(bodies[0].text))
  }
  out.push('')
  out.push('Components, with the copyright notices as their packages ship them:')
  out.push('')
  for (const pkg of group.entries) {
    let line = `- \`${pkg.name}@${pkg.version}\` — `
    if (pkg.notices.length > 0) {
      line += pkg.notices.join('; ')
      if (pkg.fromReadme) line += ' (from the package README)'
    } else {
      line += 'no copyright notice in the package'
      if (pkg.authors.length > 0) line += `; authors: ${pkg.authors.join(', ')}`
      if (pkg.repository !== null) line += `; see ${pkg.repository}`
    }
    out.push(line)
  }
  out.push('')
}
out.push('## KaTeX fonts — SIL Open Font License 1.1')
out.push('')
out.push('`build.mjs` inlines the following KaTeX woff2 fonts into `client.js` as data URLs. They ship inside the')
out.push('KaTeX package but are not covered by its MIT license: each font is licensed under the SIL Open Font')
out.push('License 1.1. The copyright notices and Reserved Font Names below are read from each font\'s own `name`')
out.push('table.')
out.push('')
out.push('| Font | Copyright (name ID 0) | Reserved Font Name |')
out.push('|---|---|---|')
for (const font of fonts) {
  out.push(`| \`${font.file}\` | ${font.copyright.join('<br>')} | \`${font.reserved}\` |`)
}
out.push('')
out.push('Each font\'s name ID 13 reads as follows, with its own Reserved Font Name from the table above:')
out.push('')
out.push(fence(fontLicense))
out.push('')
out.push(fence(ofl))
out.push('')

await writeFile(output, `${out.join('\n')}`, 'utf8')
console.log(`${output}: ${packages.length} packages in ${ordered.length} license groups, ${fonts.length} fonts`)
