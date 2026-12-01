# OpenLens Frontend Dashboard

React + Vite + TypeScript + Tailwind CSS dashboard for **OpenLens** open-source supply-chain risk intelligence.

## Setup & Local Development

```bash
npm install
npm run dev
```

### Environment Variables

Configure via `.env` or `.env.local` (both are git-ignored):

- `VITE_API_BASE_URL` — Base URL used by the browser client (defaults to `/api` so Vite proxies requests to the backend with zero CORS issues). For production/Vercel deployments, set this to your deployed HTTPS backend URL (e.g. `https://api.yourdomain.com`).
- `VITE_BACKEND_TARGET` — Local Vite dev proxy target for `/api` (defaults to `http://localhost:8000`).

## Production Build

```bash
npm run build
```

Outputs static assets to `dist/` (git-ignored).
