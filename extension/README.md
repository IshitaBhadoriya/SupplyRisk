# OpenLens Browser Extension

Manifest V3 Chrome/Edge/Brave extension that displays real-time open-source supply-chain health scores on GitHub, npm, and PyPI package pages. The badge uses the same 0–100 health scale as the OpenLens dashboard (`>= 80` Low Risk, `50–79` Moderate Risk, `< 50` High/Critical Risk) and deep-links to `{dashboardUrl}/package/{registry}/{name}`.

Network calls run in the background service worker so GitHub, npm, and PyPI Content Security Policy (CSP) rules do not block them.

## Build

From this directory:

```bash
npm install
npm run build
```

`npm run build` typechecks with `tsc --noEmit`, generates PNG icons, and emits three self-contained IIFE bundles into `dist/`:

- `dist/background.js`
- `dist/content.js`
- `dist/popup.js`

plus `dist/manifest.json`, `dist/popup.html`, and `dist/icons/`.

## Load Unpacked

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select the `extension/dist` folder (not `extension/` itself).

Reload the extension after each rebuild.

## Configuration & Live API

Open the toolbar popup to configure:

- **Backend API URL** (default: `http://localhost:8000`)
- **Dashboard URL** (default: `http://localhost:5173`)
- **Watchlist Account** (optional JWT sign-in stored in `chrome.storage.sync`)

The service worker connects directly to the OpenLens FastAPI backend:

- `GET /health`
- `GET /packages/?registry={registry}&search={name}&limit=100`
- `GET /packages/{id}/score`
- `GET /packages/{id}/history`
- `GET /packages/{id}/contributors`
- `GET /packages/{id}/advisories`
- `GET /ingestion/packages/{id}`
- `POST /auth/login`, `GET /watchlists/`, `POST /watchlists/`, `DELETE /watchlists/{package_id}`

All responses validate `response.ok` and `application/json` content-type before parsing. If the backend is unreachable, the badge displays a **Backend Offline** state instead of synthetic data.
