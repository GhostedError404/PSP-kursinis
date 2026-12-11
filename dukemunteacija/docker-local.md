# Running Recipe Match locally with Docker

This guide starts the whole system on your own computer with one command: the database, the API and the web app. You don't need Node.js or MySQL installed, only Docker.

## What gets started

`docker compose up` reads [recipe-match/docker-compose.yml](../recipe-match/docker-compose.yml) and starts three containers:

| Container | What it is | Built from |
|---|---|---|
| `db` | MySQL 8.4. Data is kept in the `db-data` volume, so it survives restarts | the official `mysql:8.4` image |
| `api` | Node.js / Express backend on port 3001 (inside Docker only) | [backend/Dockerfile](../recipe-match/backend/Dockerfile) |
| `web` | nginx serving the React app and forwarding `/api` requests to `api` | [frontend/Dockerfile](../recipe-match/frontend/Dockerfile) |

```
browser ──► http://localhost:8080 ──► web (nginx) ──/api──► api (Node) ──► db (MySQL)
```

Only `web` is reachable from your computer. `api` and `db` are visible only inside Docker's network.

Startup order is handled for you. `api` waits until `db` passes its health check. Then, before starting the server, `api` runs `db-init.js --if-empty`. On an empty database this creates the tables and loads the 790 public recipes, plus the demo households if `DEMO_MODE=true`. On later starts it prints `DB already initialised – skipping base schema and data.` and leaves your data alone.

> The root [Dockerfile](../recipe-match/Dockerfile) is **not** used here. It builds the single-container image for Railway (cloud). For local use you only need `docker-compose.yml`.

## 1. Requirements

- **Docker Desktop** (Windows/macOS) or Docker Engine with Compose v2 (Linux).
- Docker Desktop must be **running**: the whale icon in the tray should say "Engine running".
- Port **8080** must be free. You can change it, see step 2.

Check that Docker works:

```bash
docker --version
docker compose version
```

## 2. Create the `.env` file

All configuration comes from a `.env` file in the `recipe-match` folder. Copy the example:

```bash
cd recipe-match
cp .env.example .env            # Git Bash / macOS / Linux
```

```powershell
cd recipe-match
Copy-Item .env.example .env     # PowerShell
```

Open `.env` and change the placeholder values:

| Variable | Meaning | What to put |
|---|---|---|
| `DB_NAME` | database name | keep `recipes_match` |
| `DB_USER` | MySQL user the API connects as | keep `recipes` |
| `DB_PASSWORD` | that user's password | any password |
| `DB_ROOT_PASSWORD` | MySQL root password | any other password |
| `JWT_SECRET` | key used to sign login tokens | random string, **at least 16 characters** |
| `JWT_EXPIRES_IN` | how long a login lasts | `8h` is fine |
| `DEMO_MODE` | `true` creates demo accounts on a fresh DB and lists them on the login page | `true` for testing/presentation, `false` for real use |
| `WEB_PORT` | port on your computer | `8080`, or another one if 8080 is busy |

`.env` is in `.gitignore`, so it is never committed. Don't put real passwords in `.env.example`.

If a required variable is missing, Compose refuses to start and tells you which one, e.g. `Set JWT_SECRET in .env`.

## 3. Start it

From the `recipe-match` folder:

```bash
docker compose up --build
```

- `--build` builds the `api` and `web` images. The first time takes a few minutes. After that it is quick, and you only need `--build` again after changing code.
- Logs from all three containers appear in the terminal. Wait until the `api` log shows `Recipes Match API listening on http://localhost:3001`. Ignore that address: open the one in step 4.
- To run it in the background instead, add `-d`: `docker compose up --build -d`.

## 4. Open the app

Go to **http://localhost:8080** (or whichever `WEB_PORT` you set).

With `DEMO_MODE=true` you can log in with these demo accounts. The password for all of them is `demo123`.

| Email | Household | Role |
|---|---|---|
| jonas@petraiciai.test | Petraitis family | owner |
| ona@petraiciai.test | Petraitis family | member |
| rasa@kazlauskai.test | Kazlauskas family | owner |
| tomas@kazlauskai.test | Kazlauskas family | member |

You can also create a new account on the login page ("Create an account or join a household"). The public recipe catalog can be browsed without logging in.

## 5. Stop it

| Goal | Command |
|---|---|
| Stop, **keep** the data | `Ctrl+C` in the terminal, or `docker compose down` |
| Stop and **delete** the database (next start seeds again from scratch) | `docker compose down -v` |
| Start again later | `docker compose up` (add `--build` if code changed) |

`-v` deletes the `db-data` volume, which means all users, recipes and settings you created. Use it only when you want a clean start, for example after switching `DEMO_MODE`.

## Useful commands

```bash
docker compose ps                    # which containers are running and healthy
docker compose logs api              # API logs, incl. the config it received (secrets are masked)
docker compose logs -f api           # follow the logs live
docker compose exec db mysql -u recipes -p recipes_match    # open a MySQL shell (asks for DB_PASSWORD)
docker compose exec api npm run seed:large                   # add 1 000 / 5 000 / 10 000 test recipes (~1–2 min)
docker compose up -d --scale api=2 && docker compose restart web   # run two API containers
```

With two API containers, each response has an `X-Served-By` header naming the container that handled it. This shows that requests are spread across both and that the API keeps no state of its own.

Run the quality tests against the running system from the `backend` folder (this needs Node.js on your computer):

```bash
cd backend
npm install
node scripts/correctness-report.js --api http://127.0.0.1:8080
node scripts/benchmark.js --api http://127.0.0.1:8080
```

Use `127.0.0.1`, not `localhost`. On some Windows machines Node's `fetch` to `localhost` first tries IPv6 and adds about 0.6 s to every request.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| `Cannot connect to the Docker daemon` / `error during connect` | Docker Desktop isn't running. Start it and wait for "Engine running". |
| `Set JWT_SECRET in .env` (or another variable) | `.env` is missing or a value is empty. Make sure `.env` is in the `recipe-match` folder, next to `docker-compose.yml`. |
| `port is already allocated` / `bind: address already in use` | Something else uses port 8080. Set e.g. `WEB_PORT=8081` in `.env` and open http://localhost:8081. |
| `api` keeps restarting with access-denied errors | You changed `DB_USER`/`DB_PASSWORD` after the database was first created. MySQL only reads those on the first start. Run `docker compose down -v`, then `docker compose up`. |
| Demo accounts don't appear / old data still there | The database already existed. `DEMO_MODE` only matters on an empty DB. Reset it with `docker compose down -v`. |
| Code changes don't show up | Rebuild: `docker compose up --build`. |
| Page loads but every request fails (502) | `api` isn't up yet or crashed. Check `docker compose ps` and `docker compose logs api`. |
