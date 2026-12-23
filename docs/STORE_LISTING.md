# Store Submission Copy (Edge Add-ons / Chrome Web Store / Firefox AMO)

> Position this extension strictly as a **local GIF clip creation companion** — never as a full-video downloader or DRM bypass tool.

## Short Summary (≤ 132 chars)
- **EN**: Read-only companion bridge for AliceByte Cyber Amber to create crisp, compact local GIF clips from selected seconds of Bilibili videos.
- **ZH**: AliceByte「赛博琥珀」本地 GIF 创作工具的只读桥接伴侣，按需读取选定数秒片段用于浏览器本地压制高压缩 GIF。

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
- **Content script (`https://alicebyte.com/*products/cyber-amber*`)**: Enables deterministic `window.postMessage` handshaking between AliceByte's web studio and the extension without relying on hard-coded extension IDs.
