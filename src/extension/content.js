import {
  ALLOWED_ACTIONS,
  CHANNEL,
  SOURCE_EXT,
  SOURCE_PAGE,
  isAllowedPageOrigin,
} from '../shared/protocol.js'

const ALLOW_LOCALHOST = __ALLOW_LOCALHOST__
const api = typeof browser !== 'undefined' ? browser : chrome

function base64ToArrayBuffer(b64) {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

function sendRuntimeMessage(payload) {
  return new Promise((resolve, reject) => {
    try {
      const maybePromise = api.runtime.sendMessage(payload, (response) => {
        const lastError = api.runtime.lastError
        if (lastError) reject(new Error(lastError.message))
        else resolve(response)
      })
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject)
      }
    } catch (err) {
      reject(err)
    }
  })
}

window.addEventListener('message', async (event) => {
  if (event.source !== window) return
  if (!isAllowedPageOrigin(event.origin, ALLOW_LOCALHOST)) return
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
    const res = await sendRuntimeMessage({ action, payload })
    if (!res?.ok) {
      window.postMessage(
        {
          channel: CHANNEL,
          source: SOURCE_EXT,
          id,
          ok: false,
          error: res?.error || { code: 'BRIDGE_ERROR', message: 'Extension request failed' },
        },
        event.origin
      )
      return
    }
    if (action === 'FETCH_MEDIA_RANGE' && typeof res.data?.base64 === 'string') {
      const buffer = base64ToArrayBuffer(res.data.base64)
      window.postMessage(
        {
          channel: CHANNEL,
          source: SOURCE_EXT,
          id,
          ok: true,
          data: { buffer },
        },
        event.origin,
        [buffer]
      )
      return
    }
    window.postMessage(
      {
        channel: CHANNEL,
        source: SOURCE_EXT,
        id,
        ok: true,
        data: res.data,
      },
      event.origin
    )
  } catch (err) {
    window.postMessage(
      {
        channel: CHANNEL,
        source: SOURCE_EXT,
        id,
        ok: false,
        error: { code: 'RUNTIME_ERROR', message: err?.message || String(err) },
      },
      event.origin
    )
  }
})
