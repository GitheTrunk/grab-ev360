# Docker

Runs the web app, the API and a PostgreSQL database on one computer, with test people only. Open Docker Desktop, then

```sh
pnpm docker:up
```

| Open | Address |
|---|---|
| Driver | http://localhost:8080/app |
| Dealer, code `dlr_test_a` | http://localhost:8080/dealer |
| Admin | http://localhost:8080/admin |

The first start makes three random passwords in `.local/docker.env`. Git and Docker ignore that file. `pnpm docker:logs` shows what happens and `pnpm docker:down` stops everything. The data stays. To begin again with empty data, run `node scripts/docker.mjs down --volumes`. This deletes the demo database and cannot be undone.

If port 8080 is taken, set `WEB_PORT`, for example `$env:WEB_PORT=8090; pnpm docker:up` in PowerShell.

## Parts

```mermaid
flowchart LR
  Browser -->|localhost:8080| Web[web: nginx and React]
  Web -->|/api| Api[api: NestJS]
  Api --> Db[(db: PostgreSQL 17)]
  Db --- Volume[(volume: database)]
```

| File | What |
|---|---|
| `compose.yaml` | The three services. Only the web port opens, and only to this computer |
| `docker/api.Dockerfile` | `demo` for compose. `release` has production packages only and refuses to start without Supabase settings |
| `docker/web.Dockerfile` | `release` needs `VITE_API_URL` and refuses a demo API |
| `docker/nginx.*.conf` | Single page app, caching, security headers, and `/api` in the demo |

The API runs the same files in `supabase/migrations` on this database when it starts, then the test data once. Each start adds open times for the test dealers, so there is always a free time in the next 30 days. `EV360_LOCAL_DB=postgres` turns this on and the address comes from `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE`. It works only in demo mode. Staging and production still use Supabase, which adds sign-in and private photos. For Supabase itself on your computer use `pnpm db:start`.

## Tests on PostgreSQL

`pnpm test` uses the embedded database. To run every journey on a server too, give it an empty PostgreSQL:

```sh
docker run --rm -d --name ev360-test -p 127.0.0.1:5544:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
EV360_TEST_POSTGRES=true PGHOST=127.0.0.1 PGPORT=5544 PGUSER=postgres pnpm --filter ev360-api test
docker stop ev360-test
```
