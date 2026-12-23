import { createBilibiliHandler } from '../shared/bilibili.js'
import { ALLOWED_ACTIONS, isAllowedPageOrigin } from '../shared/protocol.js'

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

async function ensureHostDnrRule(url) {
  if (!api.declarativeNetRequest?.updateDynamicRules) return
  const host = new URL(url).hostname
  const ruleId = 1001
  try {
    await api.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [ruleId],
      addRules: [
        {
          id: ruleId,
          priority: 2,
          action: {
            type: 'modifyHeaders',
            requestHeaders: [
              { header: 'Referer', operation: 'set', value: 'https://www.bilibili.com/' },
              { header: 'Origin', operation: 'remove' },
            ],
          },
          condition: {
            requestDomains: [host],
            resourceTypes: ['xmlhttprequest', 'other'],
          },
        },
      ],
    })
  } catch {
    // Static ruleset already covers standard Bilibili CDN domains.
  }
}

const handler = createBilibiliHandler({
  kind: 'extension',
  async resolveRedirect(url) {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
    })
    return resp.url
  },
  async getJson(url) {
    const resp = await fetch(url, {
      method: 'GET',
      credentials: 'include',
    })
    if (!resp.ok) {
      throw Object.assign(new Error(`Bilibili API HTTP ${resp.status}`), {
        code: 'BILI_HTTP_ERROR',
      })
    }
    return resp.json()
  },
  async getRangeBytes(url, start, end) {
    await ensureHostDnrRule(url)
    const resp = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Range: `bytes=${start}-${end}`,
      },
    })
    if (!resp.ok && resp.status !== 206) {
      throw Object.assign(new Error(`Bilibili CDN Range HTTP ${resp.status}`), {
        code: 'BILI_CDN_ERROR',
      })
    }
    return new Uint8Array(await resp.arrayBuffer())
  },
})

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const senderOrigin = sender?.url ? new URL(sender.url).origin : ''
  if (!isAllowedPageOrigin(senderOrigin, ALLOW_LOCALHOST)) {
    sendResponse({
      ok: false,
      error: { code: 'FORBIDDEN_ORIGIN', message: 'Unauthorized page origin' },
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
