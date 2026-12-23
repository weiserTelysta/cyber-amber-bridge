# Offline & Userscript Installation Guide

## Option 1: Chromium / Edge / Domestic Browsers (Offline ZIP)
1. Download `cyber-amber-bridge-chromium.zip` from [GitHub Releases](https://github.com/weiserTelysta/cyber-amber-bridge/releases/latest).
2. Unzip the archive to a permanent folder on your computer.
3. Open `chrome://extensions` (or `edge://extensions`).
4. Enable **Developer mode (开发者模式)** in the top-right corner.
5. Click **Load unpacked (加载已解压的扩展程序)** and select the unzipped folder.
6. Return to `https://alicebyte.com/products/cyber-amber` — the bridge status badge will automatically turn green.

## Option 2: Firefox
1. Download `cyber-amber-bridge-firefox.zip` from Releases (or install via Firefox Add-ons once listed).
2. For local evaluation, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json` inside the unzipped folder.

## Option 3: Tampermonkey / Violentmonkey / Safari Userscripts
1. Install Tampermonkey (or Violentmonkey / Safari Userscripts).
2. Open the direct script URL `cyber-amber-bridge.user.js` from the latest GitHub Release and click **Install**.
3. Reload `https://alicebyte.com/products/cyber-amber`.
