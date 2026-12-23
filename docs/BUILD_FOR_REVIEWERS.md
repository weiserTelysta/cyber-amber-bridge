# Build Instructions for Extension Reviewers (Firefox AMO / Chrome / Edge)

This repository has **zero third-party runtime or build dependencies** (`node_modules` is not required) and produces readable, unminified, un-obfuscated JavaScript bundles.

## Environment
- Operating System: macOS, Linux, or Windows
- Runtime: Node.js `>= 22.0.0` (verified on Node.js 22 / 26)
- Archive tool: standard `zip` CLI (optional; unpacked directories are always generated)

## Reproducible Production Build Steps

```sh
# 1. Verify automated protocol & build tests
node --test tests/*.test.js

# 2. Produce clean production artifacts (no localhost origins)
node scripts/build.mjs --mode=prod
```

## Expected Outputs
- `dist/firefox/` and `dist/cyber-amber-bridge-firefox.zip` — exact artifact uploaded to Firefox AMO.
- `dist/chromium/` and `dist/cyber-amber-bridge-chromium.zip` — exact artifact uploaded to Chrome Web Store & Microsoft Edge Add-ons.
- `dist/cyber-amber-bridge.user.js` — Tampermonkey companion script.

## Source File Mapping
- `src/shared/protocol.js`: Strict read-only command whitelist, origin allowlist, and HTTPS media host validation.
- `src/shared/wbi.js`: Pure JS MD5 and Bilibili Wbi query parameter signing.
- `src/shared/bilibili.js`: Video-only DASH metadata & session-bound media URL token verification.
- `src/extension/background.js`: MV3 background listener + DNR header modification (`Referer` set, `Origin` removed).
- `src/extension/content.js`: Page-to-background message relay strictly scoped to `https://alicebyte.com`.
- `src/extension/dnr-rules.json`: Static `declarativeNetRequest` rule definitions.
- `src/extension/_locales/{en,zh_CN}/messages.json`: Localized manifest name and description, copied to `_locales/` in both packages.
