# Deployment Guide

## 1. Build Frontend Assets
```powershell
npm install
npm run build
```
This outputs production static assets into `client/dist/`.

## 2. Configure Production Environment
Set `NODE_ENV=production`, a strong unique `JWT_SECRET`, a managed MongoDB Atlas/Enterprise `MONGODB_URI`, and exact HTTPS origins for `CLIENT_ORIGIN` and `APP_BASE_URL`.

## 3. Hosting Topology
- Serve `client/dist/` behind Nginx, Cloudflare Pages, or a reverse proxy on the same site/domain as the API so HTTP-only `SameSite=Lax` cookies work seamlessly over HTTPS.
- Forward `/api/*` requests to the Node/Express server (`npm start` -> `node server/src/index.js`).
- Monitor `/api/health` for database and AI provider readiness.
- Never expose `server/.env` or any AI/SMTP/Adzuna credentials to client bundles.
