// Strict read-only semantic protocol & URL allowlists for cyber-amber-bridge.
// Zero generic fetch(url) exposure — only explicit read-only Bilibili clip operations.

export const CHANNEL = 'alicebyte:cyber-amber:v1'
export const SOURCE_PAGE = 'alicebyte-page'
export const SOURCE_EXT = 'cyber-amber-bridge'

export const ALLOWED_ACTIONS = new Set([
  'PING',
  'RESOLVE_B23',
  'GET_VIDEO_META',
  'GET_PLAYINFO',
  'FETCH_MEDIA_RANGE',
])

export const MAX_RANGE_BYTES = 50 * 1024 * 1024 // 50 MiB hard ceiling per range chunk

const BVID_RE = /^BV[0-9A-Za-z]{10}$/
const B23_RE = /^https:\/\/b23\.tv\/[A-Za-z0-9]{4,32}$/

const MEDIA_HOST_PATTERNS = [
  /\.bilivideo\.com$/i,
  /\.bilivideo\.cn$/i,
  /\.hdslb\.com$/i,
  /\.akamaized\.net$/i,
  /\.szbdyd\.com$/i,
  /\.biliapi\.net$/i,
]

export function isAllowedPageOrigin(origin, allowLocalhost = false) {
  if (origin === 'https://alicebyte.com') return true
  if (allowLocalhost) {
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
  }
  return false
}

const CYBER_AMBER_PATH_RE = /^\/(?:(?:en|ja)\/)?products\/cyber-amber(?:\/|$)/

export function isAllowedPageUrl(rawUrl, allowLocalhost = false) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (!isAllowedPageOrigin(parsed.origin, allowLocalhost)) return false
  if (allowLocalhost && parsed.origin !== 'https://alicebyte.com') return true
  return CYBER_AMBER_PATH_RE.test(parsed.pathname)
}

export function validateBvid(bvid) {
  if (typeof bvid !== 'string' || !BVID_RE.test(bvid)) {
    throw Object.assign(new Error('Invalid BV identifier'), { code: 'INVALID_BVID' })
  }
  return bvid
}

export function validateCid(cid) {
  const num = Number(cid)
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw Object.assign(new Error('Invalid cid identifier'), { code: 'INVALID_CID' })
  }
  return num
}

export function validateB23Url(url) {
  if (typeof url !== 'string' || !B23_RE.test(url.trim())) {
    throw Object.assign(new Error('Only https://b23.tv/<code > links are permitted'), {
      code: 'INVALID_B23',
    })
  }
  return url.trim()
}

export function validateMediaUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw Object.assign(new Error('Malformed media URL'), { code: 'INVALID_MEDIA_URL' })
  }
  if (parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Only HTTPS media URLs are allowed'), {
      code: 'INVALID_MEDIA_URL',
    })
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('Credentials in media URL are forbidden'), {
      code: 'INVALID_MEDIA_URL',
    })
  }
  const host = parsed.hostname.toLowerCase()
  const ok = MEDIA_HOST_PATTERNS.some((re) => re.test(host))
  if (!ok) {
    throw Object.assign(new Error(`Disallowed media host: ${host}`), {
      code: 'DISALLOWED_HOST',
    })
  }
  return parsed.href
}

export function validateByteRange(start, end) {
  const s = Number(start)
  const e = Number(end)
  if (
    !Number.isSafeInteger(s) ||
    !Number.isSafeInteger(e) ||
    s < 0 ||
    e < s ||
    e - s + 1 > MAX_RANGE_BYTES
  ) {
    throw Object.assign(new Error('Byte range out of allowed bounds'), {
      code: 'INVALID_RANGE',
    })
  }
  return { start: s, end: e }
}
