import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('Production build meets store manifest limits and strips localhost completely', async () => {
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

  // Chrome Web Store / Edge Add-ons / Firefox AMO manifest and localization limits.
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const packages = [
    ['chromium', chromiumManifest],
    ['firefox', firefoxManifest],
  ]
  const locales = ['en', 'zh_CN']
  for (const [target, manifest] of packages) {
    assert.equal(manifest.default_locale, 'en')
    assert.equal(manifest.name, '__MSG_extName__')
    assert.equal(manifest.description, '__MSG_extDesc__')
    assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12)
    assert.match(manifest.version, /^\d+(?:\.\d+){0,3}$/)
    assert.equal(manifest.version, pkg.version)
    for (const locale of locales) {
      const messages = JSON.parse(
        await readFile(`dist/${target}/_locales/${locale}/messages.json`, 'utf8')
      )
      assert.deepEqual(Object.keys(messages).sort(), ['extDesc', 'extName'])
      assert.ok(messages.extName.message.length > 0 && messages.extName.message.length <= 75)
      assert.ok(messages.extDesc.message.length > 0 && messages.extDesc.message.length <= 132)
    }
  }

  // Firefox requires data_collection_permissions for new AMO submissions; the key
  // needs Firefox 140+ on desktop and 142+ on Android.
  const gecko = firefoxManifest.browser_specific_settings.gecko
  assert.ok(Number(gecko.strict_min_version.split('.')[0]) >= 142)
  assert.deepEqual(gecko.data_collection_permissions.required, ['none'])

  // Every file referenced by a manifest must be present in its package.
  for (const [target, manifest] of packages) {
    const referencedFiles = [
      ...Object.values(manifest.icons),
      ...manifest.content_scripts.flatMap((script) => script.js),
      ...manifest.declarative_net_request.rule_resources.map((rule) => rule.path),
      manifest.background.service_worker || manifest.background.scripts?.[0],
      ...locales.map((locale) => `_locales/${locale}/messages.json`),
    ].filter(Boolean)
    for (const file of referencedFiles) await access(`dist/${target}/${file}`)
  }

  // Store uploads require manifest.json at the archive root with the same content.
  for (const [target, manifest] of packages) {
    const zip = `dist/cyber-amber-bridge-${target}.zip`
    const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' })
      .trim()
      .split('\n')
    assert.ok(entries.includes('manifest.json'))
    assert.ok(entries.every((entry) => !entry.startsWith('/') && !entry.split('/').includes('..')))
    const zippedManifest = JSON.parse(
      execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' })
    )
    assert.deepEqual(zippedManifest, manifest)
    for (const locale of locales) {
      const zippedMessages = JSON.parse(
        execFileSync('unzip', ['-p', zip, `_locales/${locale}/messages.json`], {
          encoding: 'utf8',
        })
      )
      const builtMessages = JSON.parse(
        await readFile(`dist/${target}/_locales/${locale}/messages.json`, 'utf8')
      )
      assert.deepEqual(zippedMessages, builtMessages)
    }
  }

  // DNR static ruleset stays strictly scoped to bilivideo and never overrides akamaized.net on user tabs
  const headers = dnr[0].action.requestHeaders
  assert.ok(headers.some((h) => h.header === 'Referer' && h.operation === 'set'))
  assert.ok(headers.some((h) => h.header === 'Origin' && h.operation === 'remove'))
  assert.ok(!dnr[0].condition.requestDomains.includes('akamaized.net'))
  assert.ok(dnr[0].condition.excludedInitiatorDomains.includes('bilibili.com'))

  // Distributable archives exist
  await access('dist/cyber-amber-bridge-chromium.zip')
  await access('dist/cyber-amber-bridge-firefox.zip')
  await access('dist/cyber-amber-bridge.user.js')
})
