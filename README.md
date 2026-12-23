# AliceByte Cyber Amber Bridge

Minimal, read-only browser extension (Chromium & Firefox MV3) and Tampermonkey userscript for [AliceByte Cyber Amber](https://alicebyte.com/products/cyber-amber) — a local-first Bilibili clip-to-GIF creation studio.

## Security & Architecture Highlights

- **Zero generic URL proxy**: Only 5 strict read-only semantic commands exist (`PING`, `RESOLVE_B23`, `GET_VIDEO_META`, `GET_PLAYINFO`, `FETCH_MEDIA_RANGE`). No `POST`/`PUT`/`DELETE`, no arbitrary URLs.
- **Video-only DASH slicing**: Fetches only `dash.video` tracks (skipping audio tracks completely) and reads ~3 KB `sidx` indices so only the selected seconds are fetched via HTTP `Range`.
- **Session-authorized media URLs**: `FETCH_MEDIA_RANGE` only permits URLs explicitly returned by an active `GET_PLAYINFO` call within the same session and matching the strict Bilibili CDN host allowlist.
- **Header hygiene**: `declarativeNetRequest` sets `Referer: https://www.bilibili.com/` and **removes `Origin`** on Bilibili media requests to prevent `chrome-extension://` header rejection.
- **Zero-dependency readable build**: `npm run build:prod` strips all `localhost` rules and emits clean, unminified Chromium MV3, Firefox MV3, and Tampermonkey packages.

## Quick Start

```sh
npm test
npm run build:dev   # Includes localhost / 127.0.0.1 for local testing
npm run build:prod  # Production-only (strictly https://alicebyte.com)
```

Outputs in `dist/`:
- `dist/chromium/` & `dist/cyber-amber-bridge-chromium.zip` (Edge Add-ons, Chrome Web Store, offline Chromium sideload)
- `dist/firefox/` & `dist/cyber-amber-bridge-firefox.zip` (Firefox AMO & sideload)
- `dist/cyber-amber-bridge.user.js` (Tampermonkey / Violentmonkey / Safari Userscripts)

## Documentation

- [Privacy Policy](docs/PRIVACY.md)
- [Marketplace Compliance Checklist](docs/MARKETPLACE_COMPLIANCE.md)
- [Store Listing Guide (Edge / Chrome / Firefox)](docs/STORE_LISTING.md)
- [Offline Installation Guide](docs/INSTALL_OFFLINE.md)
- [Build Verification for AMO Reviewers](docs/BUILD_FOR_REVIEWERS.md)
