import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('Production build strips localhost completely and sets DNR Origin removal + Referer', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs', '--mode=prod'], { stdio: 'pipe' })

  const chromiumManifest = JSON.parse(await readFile('dist/chromium/manifest.json', 'utf8'))
  const firefoxManifest = JSON.parse(await readFile('dist/firefox/manifest.json', 'utf8'))
  const dnr = JSON.parse(await readFile('dist/chromium/dnr-rules.json', 'utf8'))
  const userscript = await readFile('dist/cyber-amber-bridge.user.js', 'utf8')
  const contentJs = await readFile('dist/chromium/content.js', 'utf8')

  // Strictly zero localhost in prod manifests, @match headers, and ALLOW_LOCALHOST flag
  const userscriptHeader = userscript.split('// ==/UserScript==')[0]
  assert.ok(!JSON.stringify(chromiumManifest).includes('localhost'))
  assert.ok(!JSON.stringify(chromiumManifest).includes('127.0.0.1'))
  assert.ok(!JSON.stringify(firefoxManifest).includes('localhost'))
  assert.ok(!userscriptHeader.includes('localhost'))
  assert.ok(!userscriptHeader.includes('127.0.0.1'))
  assert.ok(userscript.includes('const ALLOW_LOCALHOST = false'))
  assert.ok(contentJs.includes('const ALLOW_LOCALHOST = false'))

  // Chromium vs Firefox manifest specifics
  assert.equal(chromiumManifest.background.service_worker, 'background.js')
  assert.deepEqual(firefoxManifest.background.scripts, ['background.js'])
  assert.equal(firefoxManifest.browser_specific_settings.gecko.id, 'cyber-amber-bridge@alicebyte.com')

  // DNR rule both sets Referer and removes Origin
  const headers = dnr[0].action.requestHeaders
  assert.ok(headers.some((h) => h.header === 'Referer' && h.operation === 'set'))
  assert.ok(headers.some((h) => h.header === 'Origin' && h.operation === 'remove'))

  // Distributable archives exist
  await access('dist/cyber-amber-bridge-chromium.zip')
  await access('dist/cyber-amber-bridge-firefox.zip')
  await access('dist/cyber-amber-bridge.user.js')
})
