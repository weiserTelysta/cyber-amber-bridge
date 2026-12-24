import { createBilibiliHandler } from '../shared/bilibili.js'
import {
  ALLOWED_ACTIONS,
  CHANNEL,
  MAX_RANGE_BYTES,
  SOURCE_EXT,
  SOURCE_PAGE,
  isAllowedPageUrl,
} from '../shared/protocol.js'

const ALLOW_LOCALHOST = __ALLOW_LOCALHOST__

function gmRequest(details) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      ...details,
      onload: (res) => resolve(res),
      onerror: () => reject(new Error('GM_xmlhttpRequest network error')),
      ontimeout: () => reject(new Error('GM_xmlhttpRequest timed out')),
    })
  })
}

const handler = createBilibiliHandler({
  kind: 'userscript',
  async resolveRedirect(url) {
    const res = await gmRequest({
      method: 'GET',
      url,
      anonymous: true,
      timeout: 15000,
    })
    return res.finalUrl || url
  },
  async getJson(url) {
    const res = await gmRequest({
      method: 'GET',
      url,
      anonymous: false,
      headers: {
        Referer: 'https://www.bilibili.com/',
      },
      timeout: 15000,
    })
    if (res.status < 200 || res.status >= 300) {
      throw Object.assign(new Error(`Bilibili API HTTP ${res.status}`), {
        code: 'BILI_HTTP_ERROR',
      })
    }
    return JSON.parse(res.responseText)
  },
  async getRangeBytes(url, start, end) {
    const res = await gmRequest({
      method: 'GET',
      url,
      anonymous: true,
      responseType: 'arraybuffer',
      headers: {
        Referer: 'https://www.bilibili.com/',
        Range: `bytes=${start}-${end}`,
      },
      timeout: 45000,
    })
    if (res.status !== 200 && res.status !== 206) {
      throw Object.assign(new Error(`Bilibili CDN Range HTTP ${res.status}`), {
        code: 'BILI_CDN_ERROR',
      })
    }
    const bytes = new Uint8Array(res.response)
    const expected = end - start + 1
    if (bytes.byteLength > MAX_RANGE_BYTES || bytes.byteLength > expected + 65536) {
      throw Object.assign(new Error('CDN returned unexpected oversized payload'), {
        code: 'RANGE_TOO_LARGE',
      })
    }
    return bytes
  },
})

window.addEventListener('message', async (event) => {
  if (event.source !== window) return
  if (!isAllowedPageUrl(window.location.href, ALLOW_LOCALHOST)) return
  const msg = event.data
  if (!msg || msg.channel !== CHANNEL || msg.source !== SOURCE_PAGE) return

  const { id, action, payload } = msg
  if (!id || !ALLOWED_ACTIONS.has(action)) {
    window.postMessage(
      {
        channel: CHANNEL,
        source: SOURCE_EXT,
        id,
        ok: false,
        error: { code: 'UNSUPPORTED_ACTION', message: 'Action not allowed' },
      },
      event.origin
    )
    return
  }

  try {
    const data = await handler(action, payload)
    if (action === 'FETCH_MEDIA_RANGE' && data?.buffer instanceof Uint8Array) {
      const ab = data.buffer.buffer.slice(
        data.buffer.byteOffset,
        data.buffer.byteOffset + data.buffer.byteLength
      )
      window.postMessage(
        { channel: CHANNEL, source: SOURCE_EXT, id, ok: true, data: { buffer: ab } },
        event.origin,
        [ab]
      )
      return
    }
    window.postMessage({ channel: CHANNEL, source: SOURCE_EXT, id, ok: true, data }, event.origin)
  } catch (err) {
    window.postMessage(
      {
        channel: CHANNEL,
        source: SOURCE_EXT,
        id,
        ok: false,
        error: { code: err?.code || 'BRIDGE_ERROR', message: err?.message || String(err) },
      },
      event.origin
    )
  }
})
