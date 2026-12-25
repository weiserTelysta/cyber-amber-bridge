// Shared Bilibili read-only operations used by both the MV3 background worker
// and the Tampermonkey userscript bridge.
// Strictly fetches video-only DASH tracks (dash.video) — skips dash.audio completely.

import {
  validateB23Url,
  validateBvid,
  validateByteRange,
  validateCid,
  validateMediaUrl,
} from './protocol.js'
import { signWbiParams } from './wbi.js'

let cachedWbi = { imgKey: '', subKey: '', expiresAt: 0 }
const sessionMediaTokens = new Map() // token -> { urls: Set<string>, expiresAt: number }
let tokensHydrated = false

function pruneTokens() {
  const now = Date.now()
  for (const [k, v] of sessionMediaTokens.entries()) {
    if (v.expiresAt <= now) sessionMediaTokens.delete(k)
  }
}

async function hydrateTokensOnce(transport) {
  if (tokensHydrated || typeof transport?.loadTokens !== 'function') return
  tokensHydrated = true
  try {
    const entries = await transport.loadTokens()
    const now = Date.now()
    for (const item of Array.isArray(entries) ? entries : []) {
      if (item?.token && Array.isArray(item.urls) && Number(item.expiresAt) > now) {
        if (!sessionMediaTokens.has(item.token)) {
          sessionMediaTokens.set(item.token, {
            urls: new Set(item.urls),
            expiresAt: Number(item.expiresAt),
          })
        }
      }
    }
  } catch {}
}

async function persistTokens(transport) {
  if (typeof transport?.saveTokens !== 'function') return
  pruneTokens()
  const serialized = [...sessionMediaTokens.entries()]
    .slice(-24)
    .map(([token, v]) => ({ token, urls: [...v.urls], expiresAt: v.expiresAt }))
  try {
    await transport.saveTokens(serialized)
  } catch {}
}

async function registerSessionMediaUrls(urls, transport) {
  await hydrateTokensOnce(transport)
  pruneTokens()
  const token =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`
  sessionMediaTokens.set(token, {
    urls: new Set(urls),
    expiresAt: Date.now() + 20 * 60 * 1000,
  })
  await persistTokens(transport)
  return token
}

async function assertAuthorizedMediaUrl(url, token, transport) {
  const safeUrl = validateMediaUrl(url)
  await hydrateTokensOnce(transport)
  pruneTokens()
  const entry = token ? sessionMediaTokens.get(token) : null
  if (!entry || !entry.urls.has(safeUrl)) {
    throw Object.assign(new Error('Media URL is not authorized by an active playinfo session'), {
      code: 'UNAUTHORIZED_MEDIA_URL',
    })
  }
  return safeUrl
}

function keyFromUrl(url) {
  const seg = String(url || '').split('/').pop() || ''
  return seg.split('.')[0] || ''
}

export function createBilibiliHandler(transport) {
  async function getWbiKeys() {
    if (cachedWbi.imgKey && cachedWbi.subKey && cachedWbi.expiresAt > Date.now()) {
      return cachedWbi
    }
    const nav = await transport.getJson('https://api.bilibili.com/x/web-interface/nav')
    const imgKey = keyFromUrl(nav?.data?.wbi_img?.img_url)
    const subKey = keyFromUrl(nav?.data?.wbi_img?.sub_url)
    if (!imgKey || !subKey) {
      throw Object.assign(new Error('Failed to load Bilibili Wbi signing keys'), {
        code: 'WBI_KEY_ERROR',
      })
    }
    cachedWbi = { imgKey, subKey, expiresAt: Date.now() + 20 * 60 * 1000 }
    return cachedWbi
  }

  return async function handleAction(action, payload = {}) {
    switch (action) {
      case 'PING':
        return { version: '__VERSION__', kind: transport.kind }

      case 'RESOLVE_B23': {
        const safeUrl = validateB23Url(payload.url)
        const rawFinal = await transport.resolveRedirect(safeUrl)
        let parsedFinal
        try {
          parsedFinal = new URL(String(rawFinal || ''))
        } catch {
          return { finalUrl: null, bvid: null }
        }
        const host = parsedFinal.hostname.toLowerCase()
        if (parsedFinal.protocol !== 'https:' || (host !== 'bilibili.com' && !host.endsWith('.bilibili.com'))) {
          return { finalUrl: null, bvid: null }
        }
        const match = parsedFinal.pathname.match(/BV[0-9A-Za-z]{10}/)
        const bvid = match ? match[0] : null
        const pParam = parsedFinal.searchParams.get('p')
        const pageSuffix = pParam && /^\d{1,4}$/.test(pParam) ? `?p=${pParam}` : ''
        const cleanUrl = bvid ? `https://www.bilibili.com/video/${bvid}${pageSuffix}` : null
        return { finalUrl: cleanUrl, bvid }
      }

      case 'GET_VIDEO_META': {
        const bvid = validateBvid(payload.bvid)
        const res = await transport.getJson(
          `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`
        )
        if (res?.code !== 0 || !res?.data) {
          throw Object.assign(new Error(res?.message || 'Failed to read video metadata'), {
            code: 'BILI_META_ERROR',
          })
        }
        const d = res.data
        return {
          bvid: d.bvid,
          title: d.title,
          duration: d.duration,
          tid: Number(d.tid) || 0,
          tname: d.tname || '',
          owner: d.owner?.name || '',
          pages: (d.pages || []).map((p) => ({
            cid: p.cid,
            page: p.page,
            part: p.part,
            duration: p.duration,
          })),
        }
      }

      case 'GET_PLAYINFO': {
        const bvid = validateBvid(payload.bvid)
        const cid = validateCid(payload.cid)
        const { imgKey, subKey } = await getWbiKeys()
        const signed = signWbiParams(
          {
            bvid,
            cid,
            qn: 80,
            fnval: 16,
            fnver: 0,
            fourk: 0,
          },
          imgKey,
          subKey
        )
        const res = await transport.getJson(
          `https://api.bilibili.com/x/player/wbi/playurl?${signed}`
        )
        if (res?.code !== 0 || !res?.data) {
          throw Object.assign(new Error(res?.message || 'Failed to read Bilibili playinfo'), {
            code: 'BILI_PLAYINFO_ERROR',
          })
        }
        const data = res.data
        const allowedUrls = []

        // Video-only DASH tracks; intentionally drop dash.audio since GIFs have no audio.
        const videos = (data.dash?.video || []).map((v) => {
          const baseUrl = v.baseUrl || v.base_url
          const rawBackups = v.backupUrl || v.backup_url || []
          const backupUrls = []
          if (baseUrl) {
            try {
              allowedUrls.push(validateMediaUrl(baseUrl))
            } catch {}
          }
          for (const b of Array.isArray(rawBackups) ? rawBackups : []) {
            try {
              const safeBackup = validateMediaUrl(b)
              allowedUrls.push(safeBackup)
              backupUrls.push(safeBackup)
            } catch {}
          }
          return {
            id: v.id,
            codecid: v.codecid,
            codecs: v.codecs,
            width: v.width,
            height: v.height,
            frameRate: v.frameRate || v.frame_rate,
            baseUrl,
            backupUrls,
            segmentBase: {
              initialization: v.SegmentBase?.Initialization || v.segment_base?.initialization,
              indexRange: v.SegmentBase?.indexRange || v.segment_base?.index_range,
            },
          }
        })

        const durl = (data.durl || []).map((d) => {
          if (d.url) {
            try {
              allowedUrls.push(validateMediaUrl(d.url))
            } catch {}
          }
          return { url: d.url, size: d.size, length: d.length }
        })

        const mediaToken = await registerSessionMediaUrls(allowedUrls, transport)
        return {
          format: data.format || '',
          mediaToken,
          dash: videos.length ? { video: videos } : null,
          durl: durl.length ? durl : null,
        }
      }

      case 'FETCH_MEDIA_RANGE': {
        const safeUrl = await assertAuthorizedMediaUrl(payload.url, payload.mediaToken, transport)
        const { start, end } = validateByteRange(payload.start, payload.end)
        const buffer = await transport.getRangeBytes(safeUrl, start, end)
        return { buffer }
      }

      default:
        throw Object.assign(new Error(`Unsupported action: ${action}`), {
          code: 'UNSUPPORTED_ACTION',
        })
    }
  }
}
