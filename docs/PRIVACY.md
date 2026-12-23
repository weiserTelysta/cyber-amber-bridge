# Privacy Policy — AliceByte Cyber Amber Bridge

Effective date: 2026-12-24  
Contact: `weiser@alicebyte.com`

## 1. 100% Local Processing
AliceByte Cyber Amber Bridge operates strictly inside your browser to read public Bilibili video metadata and fetch only the few seconds of video bytes you explicitly choose for local GIF encoding on `https://alicebyte.com/products/cyber-amber`.

## 2. Zero Data Collection or Upload
- This extension **does not collect, store, log, or transmit** any browsing history, Bilibili cookies, tokens, video streams, or personal information to AliceByte or any third party.
- Bilibili cookies remain solely inside your browser's native cookie jar and are used only by your browser when calling official read-only Bilibili metadata endpoints (`api.bilibili.com`).
- All GIF encoding runs locally inside your browser tab via `ffmpeg.wasm`.

## 3. Minimal Permissions
- `declarativeNetRequest`: Sets the standard `Referer: https://www.bilibili.com/` header and strips the extension `Origin` header exclusively for Bilibili media CDN byte-range requests.
- Host permissions are strictly limited to `api.bilibili.com`, `b23.tv`, and Bilibili video CDN hosts.
- Content script injection is strictly restricted to `https://alicebyte.com/products/cyber-amber*` (and its `/en/` and `/ja/` localized paths).

## 4. Contact
For privacy inquiries, security disclosures, or copyright/takedown notices, contact **weiser@alicebyte.com**.
