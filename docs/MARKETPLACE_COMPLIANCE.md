# Marketplace Compliance Checklist

Verified on 2026-12-24 for version **1.0.3**.

The automated gate is `npm test`. It rebuilds production packages and checks the
manifest limits, all manifest-referenced files, archive layout, and the
Chromium/Firefox differences below.

## Package and manifest checks

| Requirement | Limit / rule | This package | Result |
| --- | --- | --- | --- |
| Manifest V3 | `manifest_version: 3` | 3 (Chromium and Firefox) | Pass |
| Description | ≤ 132 chars (Chrome Web Store / Edge manifest validation) | en 117 / zh_CN 46 chars | Pass |
| Name | ≤ 75 chars | en 28 / zh_CN 17 chars | Pass |
| Short name | ≤ 12 chars | 11 chars (`Cyber Amber`) | Pass |
| Version | 1–4 dot-separated integers | 1.0.3 | Pass |
| Default locale | `default_locale` must match a shipped `_locales` directory | `en` | Pass |
| Localization | `__MSG_extName__` / `__MSG_extDesc__` resolve in every shipped locale | `en` and `zh_CN` message files in both packages | Pass |
| Icons | 128×128 icon listed and shipped | 16 / 48 / 128 PNGs present | Pass |
| Archive root | `manifest.json` at the zip root, no traversal paths | Both zips verified | Pass |
| Production build | no localhost / 127.0.0.1 rules | Verified by test | Pass |
| Permission | `declarativeNetRequest` only | Declared; justified below | Pass |
| Remote code | no remotely hosted executable code | No `eval`, `new Function`, `importScripts`, or external script loads | Pass |

Firefox additions:

| Requirement | Rule | This package | Result |
| --- | --- | --- | --- |
| Gecko ID | Stable add-on ID required | `cyber-amber-bridge@alicebyte.com` | Pass |
| Data collection | `data_collection_permissions` required for new AMO submissions | `required: ['none']` | Pass |
| Minimum version | That key needs Firefox 140+ (desktop) / 142+ (Android) | `strict_min_version: "142.0"` | Pass |
| Validator | Mozilla `addons-linter` | 0 errors, 0 warnings, 0 notices | Pass |

## Permission and policy review

- **Single purpose:** read Bilibili metadata and the user-selected video byte
  ranges requested by the AliceByte Cyber Amber studio for local GIF creation.
- **Minimum permissions:** `declarativeNetRequest` is used only to set the
  Bilibili `Referer` and remove the extension `Origin` header on the media
  `Range` requests. Host permissions are limited to the Bilibili API / short-link
  hosts and Bilibili media CDN domains that can appear in playinfo responses.
- **Content script scope:** only the AliceByte Cyber Amber product pages and
  their `/en/` and `/ja/` variants.
- **Data handling:** no collection, no analytics, no remote backend. See
  [PRIVACY.md](PRIVACY.md).
- **Copies for the store forms:** see [STORE_LISTING.md](STORE_LISTING.md).

## Review notes (not validation failures)

- **Header-rule scope:** the static DNR rule matches requests to the listed
  Bilibili CDN hosts, not only the extension's own fetch and not only requests
  carrying a `Range` header. It is covered by the declared host permissions and
  the justification above, but a reviewer may ask about that scope. If it ever
  blocks review, migrate the rule to a dynamic rule scoped with
  `initiatorDomains` to the extension origin.
- **Broad CDN wildcards:** `*.akamaized.net` and `*.szbdyd.com` are wide
  third-party CDN domains. They are needed because playinfo responses can use
  those CDN hosts; the extension still validates every returned URL against the
  media host allowlist before fetching.
- A clean manifest check and a clean `addons-linter` run do not replace the
  store's manual policy review.

## Manual store-console items

These are not part of the ZIP and cannot be verified from this repository:

- Chrome Web Store / Edge: privacy practices answers, permission and remote-code
  justifications, a public privacy-policy URL, screenshots, promotional assets,
  support contact, and the single-purpose description.
- Firefox AMO: listing summary/description, license, privacy-policy URL, data
  collection disclosure (`none`), and the add-on details page.
- Edge: the store listing description must be 250–10,000 characters; use the
  detailed description in `STORE_LISTING.md`.
- Edge Store Listings: add **Chinese (Simplified)** and fill in the localized
  listing fields and screenshots. `_locales/zh_CN` localizes the package and
  browser UI strings, but does not populate the store detail page by itself.

Use the public GitHub URL of [PRIVACY.md](PRIVACY.md) (or an equivalent hosted
copy) for the privacy-policy URL field.
