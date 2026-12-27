# Redis in development

The Express backend caches the public trek catalog served by `GET /api/blogs` and `GET /api/blogs/:id`. MongoDB holds the authoritative records. Checkout, availability, customer accounts, payment verification and invoices continue reading their existing data sources.

## Run locally on Windows

1. Start Docker Desktop with Linux containers. From the repository root, run `docker compose up -d redis`.
2. Add `REDIS_URL=redis://127.0.0.1:6379` to `backend/.env`. Use `REDIS_KEY_PREFIX=ukhikers:development` for local development.
3. From `backend`, run `npm ci` and `npm run dev`. Start the frontend as usual. The backend logs `Redis catalog cache ready` once connected.
4. Run `curl.exe -s -D - -o NUL http://localhost:5000/api/blogs` twice. For a fresh cache, the first response has `X-Catalog-Cache: MISS` and the second has `HIT`. Edit a trek through the dashboard and repeat. The next read should miss and return the edit.
5. Stop the container with `docker compose stop redis`. Requests continue through MongoDB with `X-Catalog-Cache: BYPASS`. Start it again with `docker compose up -d redis` to resume caching automatically. Leave `REDIS_URL` empty to run without Redis.

For the automated integration test, run these commands in PowerShell from `backend` with the local container running:

```powershell
$env:TEST_REDIS_URL = "redis://127.0.0.1:6379"
node --test tests/catalogCache.test.js
Remove-Item Env:TEST_REDIS_URL
```

## Freshness and deployment

Public catalog entries expire after 60 seconds. Writes through the catalog API invalidate the list and detail entries immediately when Redis is available. Direct MongoDB edits, seed scripts and writes made while Redis is unreachable can leave an old display price until expiry. Checkout validates the current database price before creating a new order.

The local container binds to loopback and uses disposable storage. For staging or production, configure the backend with a private Redis connection URL from your host (use `rediss://` for TLS endpoints) and a deployment-specific prefix such as `ukhikers:staging` or `ukhikers:production`. Keep the URL in backend environment settings. Redis credentials do not belong in frontend Vite variables.
