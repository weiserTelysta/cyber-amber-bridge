// Zero-dependency deterministic build script for cyber-amber-bridge.
// Builds Chromium MV3, Firefox MV3, and Tampermonkey Userscript from the same readable source.
// Usage: node scripts/build.mjs --mode=prod | --mode=dev

import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'

const modeArg = process.argv.find((a) => a.startsWith('--mode='))
const mode = modeArg ? modeArg.split('=')[1] : 'prod'
if (mode !== 'dev' && mode !== 'prod') {
  throw new Error(`Invalid build mode: ${mode}. Expected dev or prod.`)
}
const allowLocalhost = mode === 'dev'
const pkg = JSON.parse(await readFile('package.json', 'utf8'))

// Minimal deterministic PNG encoder for crisp amber-gem extension icons (no npm deps needed).
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}
function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const cx = size / 2
  const cy = size / 2
  const rOuter = size * 0.44
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / rOuter
      const dy = (y + 0.5 - cy) / rOuter
      // Diamond/amber prism silhouette
      const dist = Math.abs(dx) * 0.92 + Math.abs(dy) * 0.96
      const px = rowStart + 1 + x * 4
      if (dist <= 1.0) {
        const inner = dist < 0.65
        const t = Math.max(0, Math.min(1, (dx + dy + 1.4) / 2.8))
        raw[px] = Math.round((inner ? 248 : 86) * (1 - t) + (inner ? 236 : 240) * t)
        raw[px + 1] = Math.round((inner ? 196 : 111) * (1 - t) + (inner ? 142 : 168) * t)
        raw[px + 2] = Math.round((inner ? 110 : 224) * (1 - t) + (inner ? 68 : 84) * t)
        raw[px + 3] = 255
      }
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

// Readable inline bundler (preserves clear source for store/AMO reviewers)
async function bundleModule(files, entryCode) {
  const parts = []
  for (const file of files) {
    const src = await readFile(file, 'utf8')
    const stripped = src
      .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/^export\s+(?=(?:const|let|var|async\s+function|function)\b)/gm, '')
    parts.push(`// --- ${file} ---\n${stripped.trim()}`)
  }
  const combined = `${parts.join('\n\n')}\n\n${entryCode}`
  return combined
    .replaceAll('__ALLOW_LOCALHOST__', String(allowLocalhost))
    .replaceAll('__VERSION__', pkg.version)
}

const hostPermissions = [
  'https://api.bilibili.com/*',
  'https://b23.tv/*',
  'https://*.bilivideo.com/*',
  'https://*.bilivideo.cn/*',
  'https://*.hdslb.com/*',
  'https://*.akamaized.net/*',
  'https://*.szbdyd.com/*',
  'https://*.biliapi.net/*',
]

const contentMatches = allowLocalhost
  ? [
      'https://alicebyte.com/products/cyber-amber*',
      'https://alicebyte.com/en/products/cyber-amber*',
      'https://alicebyte.com/ja/products/cyber-amber*',
      'http://127.0.0.1/*',
      'http://localhost/*',
    ]
  : [
      'https://alicebyte.com/products/cyber-amber*',
      'https://alicebyte.com/en/products/cyber-amber*',
      'https://alicebyte.com/ja/products/cyber-amber*',
    ]

function buildManifest(target) {
  const base = {
    manifest_version: 3,
    name: 'AliceByte Cyber Amber Bridge',
    short_name: 'Cyber Amber',
    version: pkg.version,
    author: 'AliceByte (weiser@alicebyte.com)',
    homepage_url: 'https://alicebyte.com/products/cyber-amber',
    description:
      'Minimal read-only helper for AliceByte Cyber Amber local GIF studio. Reads public metadata and selected byte ranges without full-video downloads.',
    icons: {
      16: 'icons/icon-16.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    permissions: ['declarativeNetRequest'],
    host_permissions: hostPermissions,
    declarative_net_request: {
      rule_resources: [
        {
          id: 'bilibili_headers',
          enabled: true,
          path: 'dnr-rules.json',
        },
      ],
    },
    content_scripts: [
      {
        matches: contentMatches,
        js: ['content.js'],
        run_at: 'document_start',
      },
    ],
  }

  if (target === 'firefox') {
    base.background = {
      scripts: ['background.js'],
    }
    base.browser_specific_settings = {
      gecko: {
        id: 'cyber-amber-bridge@alicebyte.com',
        strict_min_version: '121.0',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    }
  } else {
    base.minimum_chrome_version = '102'
    base.background = {
      service_worker: 'background.js',
    }
  }
  return base
}

await rm('dist', { recursive: true, force: true })
await mkdir('dist/chromium/icons', { recursive: true })
await mkdir('dist/firefox/icons', { recursive: true })

const backgroundCode = `(() => {\n'use strict';\n${await bundleModule(
  ['src/shared/protocol.js', 'src/shared/wbi.js', 'src/shared/bilibili.js', 'src/extension/background.js'],
  ''
)}\n})();\n`

const contentCode = `(() => {\n'use strict';\n${await bundleModule(
  ['src/shared/protocol.js', 'src/extension/content.js'],
  ''
)}\n})();\n`

const userscriptMatches = contentMatches.map((m) => `// @match        ${m}`).join('\n')
const userscriptHeader = `// ==UserScript==
// @name         AliceByte Cyber Amber Bridge
// @namespace    https://alicebyte.com/products/cyber-amber
// @version      ${pkg.version}
// @description  Read-only Bilibili byte-range clip bridge for AliceByte Cyber Amber local GIF studio.
// @author       AliceByte (weiser@alicebyte.com)
${userscriptMatches}
// @connect      b23.tv
// @connect      api.bilibili.com
// @connect      bilivideo.com
// @connect      bilivideo.cn
// @connect      hdslb.com
// @connect      akamaized.net
// @connect      szbdyd.com
// @connect      biliapi.net
// @grant        GM_xmlhttpRequest
// @run-at       document-start
// @license      MIT
// ==/UserScript==

`

const userscriptCode = `${userscriptHeader}(() => {\n'use strict';\n${await bundleModule(
  ['src/shared/protocol.js', 'src/shared/wbi.js', 'src/shared/bilibili.js', 'src/userscript/entry.js'],
  ''
)}\n})();\n`

for (const target of ['chromium', 'firefox']) {
  const dir = `dist/${target}`
  await writeFile(`${dir}/manifest.json`, JSON.stringify(buildManifest(target), null, 2) + '\n')
  await writeFile(`${dir}/background.js`, backgroundCode)
  await writeFile(`${dir}/content.js`, contentCode)
  await copyFile('src/extension/dnr-rules.json', `${dir}/dnr-rules.json`)
  for (const sz of [16, 48, 128]) {
    await writeFile(`${dir}/icons/icon-${sz}.png`, renderIconPng(sz))
  }
}

await writeFile('dist/cyber-amber-bridge.user.js', userscriptCode)

// Package distributable ZIP archives via system zip
try {
  execFileSync('zip', ['-rq', '../cyber-amber-bridge-chromium.zip', '.'], { cwd: 'dist/chromium' })
  execFileSync('zip', ['-rq', '../cyber-amber-bridge-firefox.zip', '.'], { cwd: 'dist/firefox' })
} catch {
  console.warn('zip CLI unavailable; skipped creating .zip archives')
}

console.log(`Built cyber-amber-bridge (${mode}) -> dist/chromium, dist/firefox, dist/cyber-amber-bridge.user.js`)
