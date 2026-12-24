import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBilibiliHandler } from '../src/shared/bilibili.js'
import {
  ALLOWED_ACTIONS,
  isAllowedPageOrigin,
  isAllowedPageUrl,
  validateB23Url,
  validateBvid,
  validateByteRange,
  validateMediaUrl,
} from '../src/shared/protocol.js'
import { deriveMixinKey, signWbiParams } from '../src/shared/wbi.js'

test('Origin allowlist strictly blocks localhost in prod mode and allows only alicebyte.com', () => {
  assert.equal(isAllowedPageOrigin('https://alicebyte.com', false), true)
  assert.equal(isAllowedPageOrigin('http://localhost:3000', false), false)
  assert.equal(isAllowedPageOrigin('http://127.0.0.1:8787', false), false)
  assert.equal(isAllowedPageOrigin('https://evil.example', false), false)
  assert.equal(isAllowedPageOrigin('https://alicebyte.com.evil.example', false), false)

  assert.equal(isAllowedPageOrigin('http://localhost:3000', true), true)
  assert.equal(isAllowedPageOrigin('http://127.0.0.1:8787', true), true)

  // Strict path allowlist on production domain (only Cyber Amber routes)
  assert.equal(isAllowedPageUrl('https://alicebyte.com/products/cyber-amber', false), true)
  assert.equal(isAllowedPageUrl('https://alicebyte.com/en/products/cyber-amber?amber=123', false), true)
  assert.equal(isAllowedPageUrl('https://alicebyte.com/ja/products/cyber-amber', false), true)
  assert.equal(isAllowedPageUrl('https://alicebyte.com/about', false), false)
  assert.equal(isAllowedPageUrl('https://alicebyte.com/alicebyte-console/', false), false)
})

test('Protocol rejects arbitrary URLs, credentials, non-HTTPS, and oversized ranges', () => {
  assert.equal(ALLOWED_ACTIONS.has('FETCH'), false)
  assert.equal(validateBvid('BV1xx411c7mD'), 'BV1xx411c7mD')
  assert.throws(() => validateBvid('BV1xx;drop'), /Invalid BV/)

  assert.equal(validateB23Url('https://b23.tv/AbC1234'), 'https://b23.tv/AbC1234')
  assert.throws(() => validateB23Url('https://evil.com/AbC1234'), /b23\.tv/)

  assert.equal(
    validateMediaUrl('https://upos-sz-mirrorcos.bilivideo.com/upgcxcode/clip.m4s'),
    'https://upos-sz-mirrorcos.bilivideo.com/upgcxcode/clip.m4s'
  )
  assert.throws(() => validateMediaUrl('http://upos-sz.bilivideo.com/a.m4s'), /HTTPS/)
  assert.throws(() => validateMediaUrl('https://user:pass@upos-sz.bilivideo.com/a.m4s'), /Credentials/)
  assert.throws(() => validateMediaUrl('https://api.bilibili.com/x/web-interface/archive/like'), /Disallowed/)
  assert.throws(() => validateMediaUrl('https://internal.corp/secret'), /Disallowed/)

  assert.deepEqual(validateByteRange(0, 1024), { start: 0, end: 1024 })
  assert.throws(() => validateByteRange(100, 50), /bounds/)
  assert.throws(() => validateByteRange(0, 60 * 1024 * 1024), /bounds/)
})

test('Handler strips audio tracks and blocks unauthorized media URLs (anti-SSRF)', async () => {
  const videoUrl = 'https://upos-sz-estgoss.bilivideo.com/video/123.m4s'
  const audioUrl = 'https://upos-sz-estgoss.bilivideo.com/audio/456.m4s'
  const handler = createBilibiliHandler({
    kind: 'extension',
    async resolveRedirect() {
      return 'https://www.bilibili.com/video/BV1xx411c7mD'
    },
    async getJson(url) {
      if (url.includes('/nav')) {
        return {
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        }
      }
      return {
        code: 0,
        data: {
          format: 'mp4',
          dash: {
            video: [
              {
                id: 64,
                codecid: 7,
                width: 1280,
                height: 720,
                baseUrl: videoUrl,
                SegmentBase: { Initialization: '0-900', indexRange: '901-3200' },
              },
            ],
            audio: [{ id: 30280, baseUrl: audioUrl }],
          },
        },
      }
    },
    async getRangeBytes(_url, start, end) {
      return new Uint8Array(end - start + 1)
    },
  })

  const play = await handler('GET_PLAYINFO', { bvid: 'BV1xx411c7mD', cid: 1001 })
  assert.equal(play.dash.audio, undefined)
  assert.equal(play.dash.video.length, 1)
  assert.ok(play.mediaToken)

  // b23 redirect strips tracking params and returns clean canonical bilibili URL
  const b23Ok = await handler('RESOLVE_B23', { url: 'https://b23.tv/AbC1234' })
  assert.equal(b23Ok.bvid, 'BV1xx411c7mD')
  assert.equal(b23Ok.finalUrl, 'https://www.bilibili.com/video/BV1xx411c7mD')

  // Authorized video URL succeeds
  const ok = await handler('FETCH_MEDIA_RANGE', {
    url: videoUrl,
    start: 0,
    end: 99,
    mediaToken: play.mediaToken,
  })
  assert.equal(ok.buffer.byteLength, 100)

  // Audio URL or unissued CDN URL is rejected
  await assert.rejects(
    () =>
      handler('FETCH_MEDIA_RANGE', {
        url: audioUrl,
        start: 0,
        end: 99,
        mediaToken: play.mediaToken,
      }),
    /not authorized/
  )
  await assert.rejects(
    () =>
      handler('FETCH_MEDIA_RANGE', {
        url: videoUrl,
        start: 0,
        end: 99,
        mediaToken: 'forged-token',
      }),
    /not authorized/
  )
})

test('Wbi signer derives deterministic 32-char mixin key and w_rid signature', () => {
  const key = deriveMixinKey(
    '7cd084941338484aae1ad9425b84077c',
    '4932caff0ff746eab6f01bf08b70ac45'
  )
  assert.equal(key.length, 32)
  const signed = signWbiParams(
    { bvid: 'BV1xx411c7mD', cid: 12345 },
    '7cd084941338484aae1ad9425b84077c',
    '4932caff0ff746eab6f01bf08b70ac45',
    1700000000
  )
  assert.match(signed, /bvid=BV1xx411c7mD&cid=12345&wts=1700000000&w_rid=[0-9a-f]{32}$/)
})
