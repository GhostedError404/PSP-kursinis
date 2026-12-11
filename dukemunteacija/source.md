# `backend/src`: what each file and function does

This is the source code of the Recipe Match API: a Node.js + Express server backed by MySQL. It is a multi-tenant (SaaS) app. Every user belongs to a **household**, each household sees only its own recipes (plus the shared public catalogue, if it chooses), and each household has its own matching settings.

## Architecture in one picture

```
HTTP request
  → app.js (routes + middleware: JSON parsing, rate limiting, auth, household and role checks)
    → controllers/   reads the request, calls a service, sends JSON
      → services/    business rules and input validation
        → models/ + scoring/   pure domain logic (no database)
        → repositories/        SQL only
          → config/Database.js (mysql2 pool)
  ← errors/ + middleware/errorHandler.js turn thrown errors into HTTP status codes
```

All of these objects are created and wired together in one place, [container.js](container.js) (*dependency injection*). Every class receives what it depends on through its constructor. That is why tests can swap MySQL for fake repositories, or swap the real clock for a fixed one.

Common patterns in the code:

- `#field` are **private class fields**. Nothing outside the class can read or change them.
- Controller methods are written as **arrow-function class fields** (`login = async (req, res) => …`), so `this` still works when Express calls them as plain callbacks.
- Services **throw** `AppError` subclasses. They never build HTTP responses themselves.

---

## Contents

- [Entry points](#entry-points): `server.js`, `app.js`, `container.js`
- [config/](#config): `env.js`, `Database.js`
- [db/](#db): `initPlan.js`
- [errors/](#errors): `AppError.js`, `ValidationError.js`
- [middleware/](#middleware): `authenticate`, `requireOwnHousehold`, `requireRole`, `rateLimit`, `errorHandler`
- [security/](#security): `RateLimiter.js`
- [auth/](#auth): `TokenService`, `AuthService`, `validation`, `inviteCode`
- [models/](#models): `IngredientSet`, `Recipe`, `RecipeMatch`, `HouseholdSettings`
- [scoring/](#scoring): `RatioScoringStrategy`, `IgnoreStaplesScoringStrategy`, `ScoringStrategyRegistry`
- [services/](#services): `RecipeRecommender`, `RecipeService`, `SettingsService`, `CatalogService`, `RegistrationService`, `HouseholdService`
- [repositories/](#repositories): `RecipeRepository`, `UserRepository`, `SettingsRepository`, `HouseholdRepository`
- [controllers/](#controllers): `Auth`, `Recipe`, `Settings`, `Catalog`, `Household`
- [API endpoint summary](#api-endpoint-summary)

---

## Entry points

### server.js

The program's starting point (`npm start`). It has no exported functions.

1. `import 'dotenv/config'` loads `.env` into `process.env`.
2. `loadConfig()` reads and checks the configuration. `describeConfig()` logs it with secrets hidden.
3. Creates the `Database` connection pool.
4. `buildContainer({ jwt, repositories: mysqlRepositories(db) })` builds all services and controllers on top of MySQL.
5. `createApp(...)` builds the Express app and starts listening on `config.port`.
6. **`shutdown()`** runs on `SIGTERM` (e.g. `docker stop`) or `SIGINT` (Ctrl+C). It stops accepting new connections, waits for open requests to finish, closes the DB pool, and exits with code 0. Nothing is cut off midway.

### app.js

#### `wrap(handler)`

Express 4 doesn't catch errors from `async` handlers. `wrap` runs the handler and, if its promise is rejected, passes the error to `next(err)`, so it reaches `errorHandler`. Without it, a thrown `NotFoundError` would crash the request instead of returning 404.

#### `createApp({ controllers, tokenService, rateLimiter, demoMode, trustProxy, staticDir })`

Builds and returns the Express app (without starting it, so tests can use it directly). In order:

1. **Basic setup:** removes the `X-Powered-By` header, which would tell attackers the server runs Express. Sets `trust proxy` so `req.ip` is the real client IP behind nginx. Parses JSON bodies up to 100 kB.
2. **`X-Served-By` header:** every response carries the container's hostname. This makes load balancing across several containers visible.
3. **Public routes** under `/api`, no login needed:
   - `GET /health` returns `{ status: 'ok' }` for Docker health checks.
   - `GET /config` returns `{ demoMode }`, which the frontend uses to show the demo accounts.
   - `POST /auth/login` has two rate limits: per email and per IP. Both count only **failed** logins (HTTP 401).
   - `POST /auth/register` and `POST /auth/join` have a sign-up rate limit per IP.
   - `GET /catalog`, `/catalog/categories` and `/catalog/:recipeId` give read-only access to the public catalogue.
4. **`authenticate`:** every route after this line requires a valid JWT.
   - `GET /me` returns the current user.
5. **Household router** at `/households/:householdId/...`. `mergeParams: true` lets it read `:householdId` from the parent path. It always runs `requireOwnHousehold` first, so you can only reach your own household's data. Changing operations also require `requireRole('owner')`. See the [endpoint summary](#api-endpoint-summary).
6. **Unknown API path:** returns `NotFoundError` as JSON 404 instead of Express's HTML error page.
7. **Static frontend** (only when `staticDir` is set, i.e. the single-container build): serves the built frontend, and any other `GET` returns `index.html`, so client-side routing works on page refresh.
8. **`errorHandler`** goes last and turns every error into a JSON response.

### container.js

#### `buildContainer({ jwt, repositories, strategies, clock })`

The **composition root**: the only place where objects are created and connected.

- `repositories`: an object `{ recipes, users, settings, households, rateLimits }`. In production these come from `mysqlRepositories(db)`; tests can pass in-memory fakes.
- `strategies`: defaults to `ScoringStrategyRegistry.createDefault()` (`ratio` and `ignore_staples`).
- `clock`: a function returning "now" in ms. It is passed in so tests can control time (invite expiry, rate-limit windows).

Returns `{ tokenService, recommender, rateLimiter, controllers: { auth, recipes, settings, catalog, households } }`.

#### `mysqlRepositories(db)`

Creates the MySQL versions of all repositories plus `MySqlRateLimitStore`, all sharing one `Database` pool.

---

## config/

### env.js

#### `loadConfig(env = process.env)`

Reads environment variables into one config object and **fails at startup** if something is wrong, rather than failing later.

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3001` | |
| `DB_HOST` / `DB_PORT` | `localhost` / `3306` | |
| `DB_USER`, `DB_NAME` | **required** | |
| `DB_PASSWORD` | `''` | |
| `DB_SSL` | `false` | `'true'` turns on TLS |
| `JWT_SECRET` | **required** | must be at least 16 characters |
| `JWT_EXPIRES_IN` | `8h` | token lifetime |
| `STATIC_DIR` | not used | folder with the built frontend |
| `DEMO_MODE` | `false` | |
| `TRUST_PROXY` | `1` | see `parseTrustProxy` |

The inner helper `required(name)` collects every missing variable, so the error message lists all of them at once. `env` can be passed in so tests don't need to change `process.env`.

#### `describeConfig(config)`

Returns a copy that is safe to log: the DB password becomes `***` (or `(empty)`), and the JWT secret becomes `*** (N chars)`.

#### `parseTrustProxy(value)` (internal)

Turns `TRUST_PROXY` into what Express expects: empty → `1` (one proxy, nginx), `'true'`/`'false'` → boolean, a whole number ≥ 0 → that many proxy hops. Anything else throws.

### Database.js

#### `class Database`

A thin wrapper around a `mysql2/promise` connection pool: up to 10 connections, `utf8mb4`, UTC timezone (`'Z'`), and optional TLS.

- **`query(sql, params)`** runs a parameterised query (`?` placeholders, so no SQL injection) and returns only the rows, or the result info for `INSERT`/`UPDATE`/`DELETE`. mysql2 also expands arrays: `IN (?)` with `[a, b]` becomes `IN ('a','b')`, and `VALUES ?` with `[[…],[…]]` becomes a multi-row insert.
- **`transaction(work)`** takes one connection from the pool, runs `BEGIN`, and calls `work(tx)`, where `tx.query` runs on that same connection. If `work` succeeds it runs `COMMIT`; if anything throws it runs `ROLLBACK` and re-throws. The connection is always released. Used where several inserts must all succeed or all fail (registration, joining, creating a recipe).
- **`close()`** closes the pool. Called on shutdown.

---

## db/

### initPlan.js

#### `initPlan({ demoMode, alreadyInitialised, ifEmpty, migrations })`

A pure function (no side effects) that decides **which SQL files `scripts/db-init.js` should run, and in what order**. It is separate from the script so it can be unit-tested.

- Base files (`BASE_FILES`): `schema.sql` and `public-recipes.sql`, plus `seed-demo.sql` (`DEMO_FILES`) in demo mode.
- The base files are skipped only when `ifEmpty` is true **and** the database is already initialised.
- Migrations: only `*.sql` files, sorted by name, always run.
- Returns `{ files: [...], skippedBase: boolean }`.

---

## errors/

### AppError.js

A small hierarchy of errors that know their HTTP status. Services throw them and `errorHandler` turns them into responses.

| Class | Status | Default message / use |
|---|---|---|
| `AppError(message, status)` | any | Base class. `this.name` is set to the subclass name (`new.target.name`), which makes logs readable. |
| `ValidationError(message)` | 400 | Bad input |
| `UnauthorizedError(message?)` | 401 | "Login required." Missing or invalid token, wrong password |
| `ForbiddenError(message?)` | 403 | Logged in but not allowed (another household, wrong role) |
| `NotFoundError(message?)` | 404 | "Not found." |
| `ConflictError(message)` | 409 | Duplicate, e.g. email already registered |
| `TooManyRequestsError(retryAfterSeconds)` | 429 | Rate limit hit. Also stores `retryAfterSeconds` for the `Retry-After` header. |

### ValidationError.js

A single line that re-exports `ValidationError` from `AppError.js`, so older imports from this path keep working.

---

## middleware/

Express middleware functions. They either call `next()` to continue or `next(err)` to stop with an error.

### authenticate.js — `authenticate(tokenService)`

Returns middleware that expects `Authorization: Bearer <token>`. A missing header or a different scheme gives 401. Otherwise it calls `tokenService.verify(token)` and stores the result as **`req.auth = { userId, householdId, role, name }`**, which every later handler relies on. An invalid or expired token gives 401.

### requireOwnHousehold.js — `requireOwnHousehold(req, res, next)`

**The main tenant-isolation check.** It compares `:householdId` from the URL with `req.auth.householdId` from the token. If they differ (or the URL value isn't a whole number), the request gets 403. Because of this, controllers can safely use `req.auth.householdId`, and a user can never reach another household's data by changing the URL.

### requireRole.js — `requireRole(...roles)`

Returns middleware that allows the request only if `req.auth.role` is in `roles`, otherwise 403 ("Only the household owner…"). Used as `requireRole('owner')` on all changing household routes.

### rateLimit.js

#### `rateLimit(limiter, rule, keyOf, { countWhen })`

Returns middleware that applies one `rule` from `RATE_LIMITS`:

1. `keyOf(req)` picks what to count by (IP, email…). If it returns nothing, the limit is skipped.
2. `limiter.check(rule, key)`: if the limit is already reached, the request gets 429 with `Retry-After`.
3. Otherwise the request continues. **After the response has been sent** (`res.on('finish')`), the attempt is counted with `limiter.hit(...)`, but only if `countWhen(res)` is true. Counting happens afterwards because only then is the response status known (e.g. "was this login a failure?"). A failure to count is logged and doesn't affect the user.

#### `byIp(req)`

The key is `req.ip`. This is correct behind nginx because `trust proxy` is set.

#### `byEmail(req)`

The key is the trimmed, lowercased `email` from the request body, or `null` if there is none.

#### `failedLogin(res)`

True when the status is 401. Used so that **only failed** logins count towards the limit, and a user who types the right password is never locked out.

### errorHandler.js — `errorHandler(err, req, res, next)`

The final Express error handler (Express recognises it because it takes 4 arguments).

- `AppError` → its `status` and `{ error: message }`, plus the `Retry-After` header for 429.
- Invalid JSON body (`entity.parse.failed` from `express.json`) → 400 "Invalid JSON."
- Anything else → logged to the console, and the client only gets 500 "Internal server error.", so no internal details leak.

---

## security/

### RateLimiter.js

#### `RATE_LIMITS`

The limit settings:

| Rule | Window | Max |
|---|---|---|
| `loginPerEmail` | 15 min | 10 failed logins per email |
| `loginPerIp` | 15 min | 30 failed logins per IP |
| `signupPerIp` | 1 h | 10 registrations or joins per IP |

#### `class RateLimiter`

A **fixed-window** counter. Time is divided into windows (e.g. 15-minute blocks), and each `rule + key + window start` has its own counter, called a *bucket*. The storage is pluggable (`store`), so it works the same in memory (tests) and in MySQL (production, shared by every container).

- **`#window(rule, key)`** (private): works out the current window's start and end, and returns the bucket name `"<rule>:<key>:<windowStart>"` and its expiry time.
- **`check(rule, key)`**: reads the current count. If `hits >= max`, returns `{ blocked: true, retryAfterSeconds }` (seconds until the window ends, at least 1). Otherwise `{ blocked: false }`.
- **`hit(rule, key)`**: adds 1 to the current bucket.

#### `class MemoryRateLimitStore`

In-memory storage (a `Map`), used in tests and single-process setups.

- **`get(bucket, now)`**: the hit count, or 0 if the bucket is missing or expired.
- **`increment(bucket, expiresAt, now)`**: starts a new bucket at 1 (or restarts an expired one), otherwise adds 1.

#### `class MySqlRateLimitStore`

Storage in the `rate_limit_hits` table, so **all API containers share the same counters**.

- **`get(bucket, now)`**: `SELECT hits … WHERE bucket = ? AND expires_at > now`.
- **`increment(bucket, expiresAt, now)`**: an atomic upsert (`INSERT … ON DUPLICATE KEY UPDATE hits = hits + 1`), so simultaneous requests can't lose a count. About 2 % of the time it also deletes expired rows, a cheap cleanup that needs no separate scheduled job.

---

## auth/

### TokenService.js — `class TokenService`

Creates and checks **JWTs** (JSON Web Tokens), signed with HS256 and `JWT_SECRET`.

- **`issue(user)`**: signs a token whose `sub` is the user id and whose payload holds `hid` (household id), `role` and `name`, expiring after `expiresIn`. Because the household and role are inside the token, middleware can check access without a database query.
- **`verify(token)`**: checks the signature and expiry, accepting **only HS256** (this blocks the `alg: none` / algorithm-confusion attacks). Returns `{ userId, householdId, role, name }` as numbers and strings. Any failure becomes `UnauthorizedError`.

### AuthService.js — `class AuthService`

- **`login(email, password)`**: checks both values are non-empty strings (otherwise 400), finds the user by trimmed, lowercased email, and compares the password with bcrypt. **If the user doesn't exist, it still runs bcrypt against `DUMMY_HASH`**, so the response takes the same time either way and an attacker can't tell from the timing which emails are registered. Both "no such user" and "wrong password" give the same 401 message for the same reason. On success it returns `{ token, user }`.
- **`me(userId)`**: loads the user again (the token might belong to a deleted account, which gives 401) and returns `publicUser`.
- **`static publicUser(user)`**: the safe user object sent to clients: `{ id, email, displayName, role, household: { id, name } }`. It **never includes `passwordHash`**.

### validation.js

Input checks shared by registration and joining. Each one returns the cleaned value or throws `ValidationError`.

- **`normalizeEmail(value)`**: trims and lowercases. It must look like `something@domain.tld` and be at most 150 characters (the DB column size).
- **`validatePassword(value)`**: at least 8 characters and **at most 72 bytes** in UTF-8. bcrypt silently ignores everything after 72 bytes, so longer passwords are rejected instead of being quietly cut short.
- **`requireName(value, label)`**: trims, must be 1–100 characters. `label` is used in the error message ("Your name is required…").

### inviteCode.js

Invite codes let new members join an existing household.

- **`ALPHABET`**: `A–Z` and `2–9` **without `I`, `O`, `0` and `1`**, which are easy to mix up when typing a code by hand.
- **`INVITE_CODE_LENGTH = 12`**: 32¹² ≈ 1.2 × 10¹⁸ possible codes, far too many to guess.
- **`generateInviteCode()`**: 12 random characters from `crypto.randomInt`, a cryptographically secure source (unlike `Math.random`).
- **`normalizeInviteCode(value)`**: uppercases, removes everything except letters and digits (so `abcd-efgh-jkmn` and `ABCD EFGH JKMN` both work), and returns the code only if it is exactly 12 characters from the alphabet. Otherwise returns `null`.
- **`formatInviteCode(code)`**: shows the code in groups of 4 separated by dashes: `ABCD-EFGH-JKMN`.

---

## models/

Pure domain objects: no database, no HTTP. This is where the matching logic lives.

### IngredientSet.js — `class IngredientSet`

A set of ingredient names that ignores case and surrounding spaces. Recipes, user input and staples all use it.

- **`constructor(names)`**: normalises each name and drops empty ones. Duplicates disappear automatically (`Set`).
- **`static normalize(name)`**: `String(name).trim().toLocaleLowerCase('en')`, so `" Chicken "` → `"chicken"`. The fixed `'en'` locale keeps the result the same on any server.
- **`size`** (getter): the number of unique ingredients.
- **`isEmpty()`**: true when `size === 0`.
- **`has(name)`**: checks membership, normalising `name` first.
- **`toArray()`**: the normalised names as an array.
- **`intersect(other)`**: a new set of names that are in **both** sets (what you have).
- **`difference(other)`**: a new set of names in this set but **not** in `other` (what's missing).

### Recipe.js — `class Recipe`

A recipe with its ingredients, the subset that are staples, and optional details.

- **`constructor(id, name, ingredientNames, stapleNames, details)`**:
  - `#ingredients` = `IngredientSet` of all ingredients.
  - `#staples` = the recipe's ingredients that are also in `stapleNames`. A staple the recipe doesn't use is never included.
  - `#displayNames` = a `Map` from normalised name to **original spelling** (the first spelling seen), so the API shows "Chicken" rather than "chicken".
  - `#details` = `isPublic`, `category`, `instructions`, `imageUrl`, `sourceUrl`, `measures` (`{ ingredientName: "200 g" }`), each with a safe default.
- **Getters:** `id`, `name`, `ingredients`, `staples`, `isPublic`, `category`, `imageUrl`.
- **`toSummaryJSON()`**: the short form for lists: id, name, isPublic, category, imageUrl, `ingredients` (display names) and `staples` (display names).
- **`toJSON()`**: the full form for the detail page. The summary plus `instructions`, `sourceUrl` and `ingredientDetails: [{ name, measure, staple }]`. Called automatically by `res.json()`.

### RecipeMatch.js — `class RecipeMatch`

**The result of scoring one recipe against the user's ingredients.**

- **`constructor(recipe, matched, missing, ignored)`**: `matched` = recipe ingredients the user has, `missing` = ones they don't, `ignored` = ingredients left out of the score (staples under the `ignore_staples` strategy).
- **Getters:** `recipe`, `matched`, `missing`, `ignored`.
- **`counted`**: `matched.size + missing.size`, the number of ingredients that count towards the score (ignored ones excluded).
- **`score`**: `matched / counted` as a fraction from 0 to 1 (0 if nothing counts).
- **`percent`**: `floor(matched × 100 / counted)`. It uses whole-number arithmetic, so 3 of 4 gives exactly **75**, with no floating-point error like `74.99999`.
- **`meetsThreshold(minPercent)`**: `matched × 100 >= minPercent × counted`. Comparing by cross-multiplying avoids division and rounding, so a recipe at exactly the threshold is always included.
- **`static compare(a, b)`**: the ranking used for sorting:
  1. **higher match ratio first**, compared exactly by cross-multiplying (`b.matched·a.counted − a.matched·b.counted`) instead of comparing rounded percentages;
  2. if the ratios are equal, **fewer missing ingredients** first. For example, 2 of 4 (2 missing) ranks above 4 of 8 (4 missing): both are 50 %, but the first needs less shopping;
  3. then **alphabetically by name**, so the order is always the same.
- **`toJSON()`**: what the API returns for each result: id, name, isPublic, category, imageUrl, `percent`, `matchedIngredients`, `missingIngredients`, `ignoredIngredients`, `totalIngredients`, `countedIngredients`.

### HouseholdSettings.js — `class HouseholdSettings`

One household's matching settings, as an **unchangeable** value object (`Object.freeze`).

- **Defaults** (static): `minMatchPercent = 50`, `scoringStrategy = 'ratio'`, `includePublicRecipes = true`.
- **`constructor({ householdId, minMatchPercent, scoringStrategy, includePublicRecipes })`**: any missing value falls back to the default.
- **`static defaults(householdId)`**: settings with every default. Used when a household has no settings row yet.
- **`toJSON()`**: the three settings, without `householdId`.

---

## scoring/

An implementation of the **Strategy design pattern**. Each strategy decides *which* recipe ingredients count towards the match. Every strategy has the same shape: `id`, `label`, `score(recipe, available) → RecipeMatch`. Each household chooses one in its settings.

### RatioScoringStrategy.js — `class RatioScoringStrategy`

- `id` = `'ratio'`, `label` = "All recipe ingredients".
- **`score(recipe, available)`**: every ingredient counts. matched = recipe ∩ available, missing = recipe − available.
  *Example:* recipe {Chicken, Rice, Onion, Carrots}, input {Chicken, Rice, Onion} → 3/4 = **75 %**.

### IgnoreStaplesScoringStrategy.js — `class IgnoreStaplesScoringStrategy`

- `id` = `'ignore_staples'`, `label` = "Ignore pantry staples (salt, oil)".
- **`score(recipe, available)`**: leaves out staples (Salt, Oil, Water, Black Pepper), on the assumption that every kitchen has them. counted = recipe − staples, and the staples are reported as `ignored`.
  - **Special case:** if the recipe is made *only* of staples, removing them would leave nothing to score, so it falls back to counting everything (like `ratio`).

### ScoringStrategyRegistry.js — `class ScoringStrategyRegistry`

Keeps strategies by `id`, so a new strategy can be added without changing any other code (*open/closed principle*).

- **`register(strategy)`**: adds a strategy, throwing if the id is already taken. Returns `this`, so calls can be chained.
- **`has(id)`**: whether the id exists (used to validate settings).
- **`get(id)`**: returns the strategy, or throws `ValidationError` for an unknown id.
- **`list()`**: `[{ id, label }]` for the settings screen.
- **`static createDefault()`**: a registry with `ratio` and `ignore_staples`.

---

## services/

Business logic. Services check input, apply the rules, and talk to repositories. They know nothing about HTTP.

### RecipeRecommender.js — `class RecipeRecommender`

**The core feature: "what can I cook with what I have?"**

- **`recommend(householdId, rawIngredients)`**:
  1. `#parseInput` turns the input into an `IngredientSet`.
  2. Loads the household's settings and picks the chosen strategy.
  3. Asks the repository for **candidates only**: recipes that share at least one ingredient with the input (from this household, plus the public catalogue if turned on). Recipes with 0 matches could never pass the threshold, so they aren't loaded at all. This is what keeps it fast with 10,000 recipes.
  4. Scores each candidate with the strategy, **keeps** those with `meetsThreshold(minMatchPercent)`, and **sorts** them with `RecipeMatch.compare`.
  5. Returns `{ matches, warning, settings }`.
- **`#parseInput(raw)`** (private): the input must be an array (otherwise 400) and contain at least one non-empty ingredient (otherwise 400).
- **`#buildWarning(matches)`** (private): if any result is below `LOW_MATCH_PERCENT` (60 %), returns a warning that some recipes will need extra shopping. Otherwise `null`.

### RecipeService.js — `class RecipeService`

Managing a household's own recipes.

- **`list(householdId)`**: all of the household's own recipes (not public ones), with full details.
- **`listIngredients(householdId)`**: every ingredient name used by recipes the household can see, including the public catalogue if turned on in settings. The frontend uses it for ingredient suggestions.
- **`get(householdId, recipeId)`**: one of the household's own recipes, or 404. Because the household id is always part of the lookup, a recipe from another household also gives 404, so the response doesn't even reveal that it exists.
- **`create(householdId, input)`**: checks and saves a new recipe:
  - name required, at most 150 characters;
  - `ingredients` must be an array; values are trimmed, blanks and **duplicates that differ only in case** are dropped (the first spelling is kept), each name may be at most 100 characters;
  - 1–30 ingredients (`MAX_INGREDIENTS`);
  - instructions optional, at most 5000 characters (`MAX_INSTRUCTIONS`); empty is stored as `null`.
- **`delete(householdId, recipeId)`**: deletes the recipe only if it belongs to this household, otherwise 404.

### SettingsService.js — `class SettingsService`

- **`get(householdId)`**: the household's `HouseholdSettings` (defaults if none are saved).
- **`availableStrategies()`**: `[{ id, label }]` from the registry.
- **`update(householdId, input)`**: a **partial update**. Any field not sent keeps its current value. It then checks: `minMatchPercent` must be a whole number from 1 to 100, `scoringStrategy` must be registered, `includePublicRecipes` must be a real boolean. It saves a new `HouseholdSettings` and returns it.

### CatalogService.js — `class CatalogService`

Read-only browsing of the public catalogue (recipes with `household_id = NULL`). No login needed.

- **`search({ q, category, page })`**: cleans the query parameters (page ≥ 1, search text cut to 100 characters, category to 60, empty → `null`) and returns one page of `PAGE_SIZE` (24): `{ total, page, pageSize, recipes }`, each recipe in summary form.
- **`categories()`**: `[{ name, count }]` for each category.
- **`get(recipeId)`**: one public recipe, or 404. A household's private recipe can never be fetched here.

### RegistrationService.js — `class RegistrationService`

Creating accounts.

- **`register(input)`**: checks email, password, display name and household name, hashes the password with bcrypt (10 rounds), and **in one transaction** creates the new household, the user as its **owner**, and default settings. Returns `{ token, user }`, so the user is logged in immediately. A duplicate email gives 409.
- **`join(input)`**: the same checks plus the invite code. In one transaction it finds a valid invite (not used, not expired), creates the user as a **member** of that household, and marks the invite as used. An invalid or expired code gives 400.
- **`#session(userId)`** (private): loads the new user and returns `{ token, user }`.

### HouseholdService.js — `class HouseholdService`

Household members and invites.

- **`members(householdId)`**: `[{ id, displayName, email, role }]` (no password hashes).
- **`listInvites(householdId)`**: active invites (not used, not expired), with codes formatted as `XXXX-XXXX-XXXX`.
- **`createInvite(householdId, createdBy)`**: refuses if there are already `MAX_ACTIVE_INVITES` (20) active invites (400), otherwise creates a random code valid for `INVITE_TTL_MS` (7 days). Returns `{ code, expiresAt }`.
- **`revokeInvite(householdId, rawCode)`**: normalises the code and deletes it only if it belongs to this household and hasn't been used. Otherwise 404.

---

## repositories/

The **only** layer that contains SQL. Each class receives a `Database` (or anything with the same `query`/`transaction` methods) and returns plain objects or domain models. Every query uses `?` placeholders.

### RecipeRepository.js

#### Helpers (internal)

- **`visibleTo(alias, includePublic)`**: builds the SQL condition for "recipes this household may see": `household_id = ?`, or `(household_id = ? OR household_id IS NULL)` when public recipes are included.
- **`SUMMARY_COLUMNS` / `FULL_COLUMNS`**: the columns selected for list views and detail views (full adds `instructions` and `source_url`).

#### `class RecipeRepository`

- **`findIngredientNames(householdId, includePublic)`**: unique ingredient names used by the recipes the household can see, sorted.
- **`findCandidatesByIngredients(householdId, ingredientSet, includePublic)`**: **the performance-critical query.** An inner subquery finds the ids of visible recipes that contain *at least one* of the given ingredients, and the outer query then loads *all* ingredients of only those recipes. MySQL compares names using the table's case-insensitive collation. Returns `Recipe[]`, or `[]` immediately for empty input.
- **`findAllByHousehold(householdId)`**: all of the household's own recipes with full details, sorted by recipe name and then ingredient name.
- **`findById(householdId, recipeId)`**: one recipe, **only if it belongs to that household**, or `null`.
- **`findPublicById(recipeId)`**: one public recipe (`household_id IS NULL`), or `null`.
- **`searchPublic({ query, category, limit, offset })`**: paged catalogue search, done in 3 steps: (1) `COUNT(*)` for the total, (2) the ids for this page, sorted by name with `LIMIT/OFFSET`, (3) the ingredients for just those ids. Paging on recipe ids rather than on joined rows means each page has exactly `limit` recipes. The search text is escaped for `LIKE` (`\`, `%` and `_` are matched literally), so typing `%` doesn't match everything.
- **`findPublicCategories()`**: `[{ name, count }]` for public recipes with a category.
- **`create(householdId, { name, ingredients, instructions })`**: in one transaction it inserts the recipe, adds any new ingredient names (`INSERT IGNORE`, so existing names are reused), and links them to the recipe by name. Then it returns the saved recipe via `findById`.
- **`delete(householdId, recipeId)`**: deletes only if it belongs to the household. Returns `true` if a row was deleted. Its ingredient links are removed by `ON DELETE CASCADE`.
- **`#toRecipes(rows)`** (private): the SQL joins return **one row per recipe–ingredient pair**. This groups the rows by `recipe_id` (keeping SQL order), collects ingredients, staples (`is_staple`) and measures, marks `isPublic` when `household_id` is `NULL`, and creates `Recipe` objects.

### UserRepository.js — `class UserRepository`

`SELECT_USER` joins `users` with `households`, so every user comes with its household name.

- **`findByEmail(email)`**: the user or `null` (used by login).
- **`findByHousehold(householdId)`**: all users of a household, ordered by `role DESC` and then name.
  > Note: `role` is `ENUM('owner','member')`, and MySQL sorts ENUMs by their position in the list, not alphabetically. `DESC` therefore puts **members before the owner**. If the owner should be listed first, change it to `ORDER BY u.role ASC` (or `FIELD(u.role, 'owner', 'member')`).
- **`findById(id)`**: the user or `null`.
- **`static #toUser(row)`** (private): turns snake_case columns into a camelCase object: `{ id, householdId, email, passwordHash, displayName, role, householdName }`. The hash is included here for login, but services never send it to clients.

### SettingsRepository.js — `class SettingsRepository`

- **`findByHousehold(householdId)`**: reads `household_settings` and returns a `HouseholdSettings`, or the **defaults** if there is no row. MySQL `TINYINT` is converted to a real boolean.
- **`save(settings)`**: an upsert (`INSERT … ON DUPLICATE KEY UPDATE`): creates the row or updates it in a single query.

### HouseholdRepository.js — `class HouseholdRepository`

- **`createWithOwner({ householdName, email, passwordHash, displayName })`**: in one transaction it creates the household, then the owner user, then the default settings row. Returns the new user id. If any step fails, nothing is saved.
- **`joinWithInvite({ code, now, email, passwordHash, displayName })`**: in one transaction it finds a valid invite with **`SELECT … FOR UPDATE`**. This locks the row, so two people using the same code at the same moment can't both succeed. It then creates the member user and marks the invite used (`used_by`, `used_at`). Returns the user id, or `null` if the code is invalid or expired.
- **`createInvite({ code, householdId, createdBy, expiresAt })`**: inserts the invite.
- **`listActiveInvites(householdId, now)`**: unused, unexpired invites, newest first: `[{ code, expiresAt, createdAt }]`.
- **`revokeInvite(householdId, code)`**: deletes an unused invite of that household. Returns `true` if one was deleted.

#### `insertUser(tx, householdId, email, passwordHash, displayName, role)` (internal function)

Inserts a user inside the given transaction and returns its id. MySQL's duplicate-key error (`ER_DUP_ENTRY` on the unique `email`) becomes `ConflictError` ("An account with this email already exists.", 409). Checking for duplicates this way, rather than looking first and inserting afterwards, works correctly even when two sign-ups with the same email arrive at the same moment.

---

## controllers/

Thin HTTP adapters. Each method reads values from `req` (`params`, `query`, `body`, and `req.auth` set by `authenticate`), calls one service, and sends JSON with the right status. They contain no business logic. Errors bubble up through `wrap` to `errorHandler`.

The household id always comes from **`req.auth.householdId`** (the token), never from the URL. `requireOwnHousehold` has already confirmed the two are equal.

### AuthController.js

| Method | Calls | Response |
|---|---|---|
| `register` | `registrationService.register(body)` | 201 `{ token, user }` |
| `join` | `registrationService.join(body)` | 201 `{ token, user }` |
| `login` | `authService.login(email, password)` | 200 `{ token, user }` |
| `me` | `authService.me(req.auth.userId)` | 200 `{ user }` |

### RecipeController.js

| Method | Calls | Response |
|---|---|---|
| `listIngredients` | `recipeService.listIngredients` | `{ ingredients }` |
| `listRecipes` | `recipeService.list` | `{ recipes }` |
| `getRecipe` | `recipeService.get(hh, Number(:recipeId))` | `{ recipe }` |
| `createRecipe` | `recipeService.create(hh, body)` | 201 `{ recipe }` |
| `deleteRecipe` | `recipeService.delete(hh, id)` | 204 (no body) |
| `recommend` | `recommender.recommend(hh, body.ingredients)` | `{ results, warning, settings }` |

### SettingsController.js

| Method | Calls | Response |
|---|---|---|
| `get` | `settingsService.get` + `availableStrategies()` | `{ settings, strategies }` |
| `update` | `settingsService.update(hh, body)` | `{ settings }` |

### CatalogController.js

| Method | Calls | Response |
|---|---|---|
| `search` | `catalogService.search(req.query)` | `{ total, page, pageSize, recipes }` |
| `categories` | `catalogService.categories()` | `{ categories }` |
| `get` | `catalogService.get(Number(:recipeId))` | `{ recipe }` |

### HouseholdController.js

| Method | Calls | Response |
|---|---|---|
| `members` | `householdService.members` | `{ members }` |
| `listInvites` | `householdService.listInvites` | `{ invites }` |
| `createInvite` | `householdService.createInvite(hh, userId)` | 201 `{ invite }` |
| `revokeInvite` | `householdService.revokeInvite(hh, :code)` | 204 |

---

## API endpoint summary

All paths start with `/api`. 🔒 = needs `Authorization: Bearer <token>`. 👑 = owner only. Household routes (`/households/:id/...`) also require `:id` to be the caller's own household.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | health check |
| GET | `/config` | public | `{ demoMode }` |
| POST | `/auth/login` | public, rate-limited | log in |
| POST | `/auth/register` | public, rate-limited | new household + owner |
| POST | `/auth/join` | public, rate-limited | join with invite code |
| GET | `/catalog?q=&category=&page=` | public | search public recipes |
| GET | `/catalog/categories` | public | catalogue categories |
| GET | `/catalog/:recipeId` | public | public recipe details |
| GET | `/me` | 🔒 | current user |
| GET | `/households/:id/ingredients` | 🔒 | known ingredient names |
| GET | `/households/:id/recipes` | 🔒 | own recipes |
| GET | `/households/:id/recipes/:recipeId` | 🔒 | recipe details |
| POST | `/households/:id/recipes` | 🔒👑 | create recipe |
| DELETE | `/households/:id/recipes/:recipeId` | 🔒👑 | delete recipe |
| POST | `/households/:id/recommendations` | 🔒 | **find matching recipes** |
| GET | `/households/:id/settings` | 🔒 | settings + strategies |
| PUT | `/households/:id/settings` | 🔒👑 | change settings |
| GET | `/households/:id/members` | 🔒 | members list |
| GET | `/households/:id/invites` | 🔒👑 | active invites |
| POST | `/households/:id/invites` | 🔒👑 | create invite |
| DELETE | `/households/:id/invites/:code` | 🔒👑 | revoke invite |
