# Store Submission Copy (Edge Add-ons / Chrome Web Store / Firefox AMO)

> Position this extension strictly as a **local GIF clip creation companion** — never as a full-video downloader or DRM bypass tool.

## Short Summary (≤ 132 chars)
- **EN**: Read-only helper for AliceByte Cyber Amber local GIF studio. Reads selected clip ranges without full-video downloads.
- **ZH**: AliceByte 赛博琥珀本地 GIF 工作台的只读桥接扩展，仅读取自选片段，不下载整片。

## Detailed Description
AliceByte Cyber Amber Bridge is a lightweight (< 100 KB), open-source, read-only companion extension for the web studio at `https://alicebyte.com/products/cyber-amber`.

### What it does
- Reads public video metadata (title, multi-part list) when you paste a Bilibili link into AliceByte Cyber Amber.
- Reads only the ~3 KB segment index (`sidx`) and the few seconds of video bytes corresponding to your chosen start/end timestamps — never downloading full videos.
- Passes those selected video bytes directly to your local `ffmpeg.wasm` tab so you can trim, crop, and encode compact two-pass palette GIFs entirely on your own device.

### Privacy & Minimal Permissions
- Zero telemetry, zero remote servers, zero data collection.
- Strictly read-only (`GET` only); cannot post comments, like videos, or modify your account.
- Activates exclusively on `https://alicebyte.com/products/cyber-amber` (and its `/en/` & `/ja/` paths).
- Full source code and reproducible build instructions are publicly audited at `https://github.com/weiserTelysta/cyber-amber-bridge`.

## Permission Justification (for Chrome Web Store / Edge / AMO forms)
- **`declarativeNetRequest`**: Required to set `Referer: https://www.bilibili.com/` and remove `Origin` on short HTTP `Range` requests to Bilibili media CDN domains so selected clip segments can be read into local browser memory for GIF creation.
- **`host_permissions` (`api.bilibili.com`, `b23.tv`, Bilibili CDN domains)**: Used exclusively for read-only metadata lookup and byte-range clip reading initiated by explicit user clicks on `alicebyte.com/products/cyber-amber`.
- **Content script (`https://alicebyte.com/products/cyber-amber*`, plus the `/en/` and `/ja/` variants)**: Enables deterministic `window.postMessage` handshaking between AliceByte's web studio and the extension without relying on hard-coded extension IDs.

## Single Purpose (Chrome Web Store / Edge / AMO)
Read Bilibili video metadata and the user-selected video byte ranges requested by the AliceByte Cyber Amber studio, so the studio can create GIF clips locally. The extension has no other purpose, no UI of its own, and no server backend.

## Remote Code Justification
No remote code is executed. All JavaScript is bundled inside the package (readable and unminified), there are no external `<script>` loads, `eval`, `new Function`, or `importScripts` calls, and `ffmpeg.wasm` runs only in the AliceByte web page, not in the extension.

## Data Use Justification
The extension does not collect, sell, or transmit data to AliceByte or any third party. It performs read-only `GET` requests to Bilibili only after a user action in the AliceByte Cyber Amber studio. Responses stay in the browser tab for local GIF encoding. The only storage is in-memory session state (Wbi key cache and playinfo media tokens) in the background service worker.

## Manifest Localization (`_locales`)
Both packages declare `default_locale: "en"` and ship `_locales/en/messages.json` and `_locales/zh_CN/messages.json`. `name` and `description` use the `__MSG_extName__` and `__MSG_extDesc__` placeholders.
- **zh_CN name:** AliceByte 赛博琥珀桥接层
- **zh_CN description:** AliceByte 赛博琥珀本地 GIF 工作台的只读桥接扩展，仅读取自选片段，不下载整片。

These locale files localize the package/browser strings only. To show a Chinese store detail page, also choose Chinese (Simplified) in the Edge Store Listings page and fill in the localized listing fields and screenshots.
