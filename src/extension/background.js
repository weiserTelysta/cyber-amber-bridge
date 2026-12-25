import { createBilibiliHandler } from '../shared/bilibili.js'
import { ALLOWED_ACTIONS, MAX_RANGE_BYTES, isAllowedPageUrl } from '../shared/protocol.js'

const ALLOW_LOCALHOST = __ALLOW_LOCALHOST__
const api = typeof browser !== 'undefined' ? browser : chrome

function uint8ToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

const SESSION_DNR_DOMAINS = [
  'bilivideo.com',
  'bilivideo.cn',
  'hdslb.com',
  'akamaized.net',
  'szbdyd.com',
  'biliapi.net',
  'api.bilibili.com',
]
const sessionDnrDomains = new Set(SESSION_DNR_DOMAINS)
let sessionDnrReady = false
let dnrUpdateQueue = Promise.resolve()

function isDomainCoveredByDnr(host) {
  if (!host) return true
  for (const d of sessionDnrDomains) {
    if (host === d || host.endsWith('.' + d)) return true
  }
  return false
}

// Zero-permission MV3 Service Worker token persistence via Cache API (survives 30s SW idle sleep)
const TOKEN_CACHE_NAME = 'cyber-amber-media-tokens-v1'
const TOKEN_CACHE_URL = 'https://alicebyte.internal/media-tokens'

async function loadPersistedTokens() {
  if (typeof caches === 'undefined') return []
  try {
    const cache = await caches.open(TOKEN_CACHE_NAME)
    const res = await cache.match(TOKEN_CACHE_URL)
    if (!res) return []
    const data = await res.json()
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

async function savePersistedTokens(entries) {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(TOKEN_CACHE_NAME)
    await cache.put(
      TOKEN_CACHE_URL,
      new Response(JSON.stringify(entries), {
        headers: { 'Content-Type': 'application/json' },
      })
    )
  } catch {}
}

function fetchWithTimeout(url, options, timeoutMs) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) })
  }
  return fetch(url, options)
}

// Scoped strictly to tabIds: [-1] (extension background worker only) — NEVER affects any user tab!
// Serialized via dnrUpdateQueue and skipped when host is already covered to prevent Promise.all races.
function ensureBackgroundDnrRule(extraHost = '') {
  if (!api.declarativeNetRequest?.updateSessionRules) return Promise.resolve()
  const cleanHost = String(extraHost || '').trim().toLowerCase()
  const needsAdd = Boolean(cleanHost && !isDomainCoveredByDnr(cleanHost))
  if (sessionDnrReady && !needsAdd) return dnrUpdateQueue

  dnrUpdateQueue = dnrUpdateQueue.then(async () => {
    const stillNeedsAdd = Boolean(cleanHost && !isDomainCoveredByDnr(cleanHost))
    if (sessionDnrReady && !stillNeedsAdd) return
    if (stillNeedsAdd) sessionDnrDomains.add(cleanHost)
    try {
      await api.declarativeNetRequest.updateSessionRules({
        removeRuleIds: [901],
        addRules: [
          {
            id: 901,
            priority: 2,
            action: {
              type: 'modifyHeaders',
              requestHeaders: [
                { header: 'Referer', operation: 'set', value: 'https://www.bilibili.com/' },
                { header: 'Origin', operation: 'remove' },
              ],
            },
            condition: {
              tabIds: [-1],
              requestDomains: [...sessionDnrDomains],
              resourceTypes: ['xmlhttprequest', 'other'],
            },
          },
        ],
      })
      sessionDnrReady = true
    } catch {
      // Fallback to static dnr-rules.json for bilivideo domains.
    }
  })
  return dnrUpdateQueue
}

const handler = createBilibiliHandler({
  kind: 'extension',
  loadTokens: loadPersistedTokens,
  saveTokens: savePersistedTokens,
  async resolveRedirect(url) {
    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        redirect: 'follow',
        credentials: 'omit',
      },
      15000
    )
    const finalUrl = resp.url
    try {
      await resp.body?.cancel()
    } catch {}
    return finalUrl
  },
  async getJson(url) {
    await ensureBackgroundDnrRule()
    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        credentials: 'include',
      },
      15000
    )
    if (!resp.ok) {
      throw Object.assign(new Error(`Bilibili API HTTP ${resp.status}`), {
        code: 'BILI_HTTP_ERROR',
      })
    }
    return resp.json()
  },
  async getRangeBytes(url, start, end) {
    const host = new URL(url).hostname.toLowerCase()
    await ensureBackgroundDnrRule(host)
    const expected = end - start + 1
    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        credentials: 'omit',
        headers: {
          Range: `bytes=${start}-${end}`,
        },
      },
      45000
    )
    if (!resp.ok && resp.status !== 206) {
      throw Object.assign(new Error(`Bilibili CDN Range HTTP ${resp.status}`), {
        code: 'BILI_CDN_ERROR',
      })
    }
    const cl = Number(resp.headers.get('content-length'))
    if (Number.isFinite(cl) && (cl > MAX_RANGE_BYTES || cl > expected + 65536)) {
      throw Object.assign(new Error('CDN returned unexpected oversized payload'), {
        code: 'RANGE_TOO_LARGE',
      })
    }
    const bytes = new Uint8Array(await resp.arrayBuffer())
    if (bytes.byteLength > MAX_RANGE_BYTES || bytes.byteLength > expected + 65536) {
      throw Object.assign(new Error('CDN returned unexpected oversized payload'), {
        code: 'RANGE_TOO_LARGE',
      })
    }
    return bytes
  },
})

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isAllowedPageUrl(sender?.url || '', ALLOW_LOCALHOST)) {
    sendResponse({
      ok: false,
      error: { code: 'FORBIDDEN_ORIGIN', message: 'Unauthorized page URL' },
    })
    return false
  }
  const action = message?.action
  if (!ALLOWED_ACTIONS.has(action)) {
    sendResponse({
      ok: false,
      error: { code: 'UNSUPPORTED_ACTION', message: 'Action not allowed' },
    })
    return false
  }

  handler(action, message.payload)
    .then((data) => {
      if (action === 'FETCH_MEDIA_RANGE' && data?.buffer instanceof Uint8Array) {
        sendResponse({ ok: true, data: { base64: uint8ToBase64(data.buffer) } })
      } else {
        sendResponse({ ok: true, data })
      }
    })
    .catch((err) => {
      sendResponse({
        ok: false,
        error: { code: err?.code || 'BRIDGE_ERROR', message: err?.message || String(err) },
      })
    })
  return true
})
