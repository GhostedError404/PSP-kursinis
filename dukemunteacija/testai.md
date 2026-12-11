# `backend/test`: what each test file and helper does

The backend's automated tests. They use Node's built-in test runner (`node:test` + `node:assert/strict`) and [supertest](https://github.com/ladjs/supertest), which sends HTTP requests to the Express app **in memory**, without opening a port.

```bash
npm test                    # runs every *.test.js file (node --test)
npm run test:correctness    # correctness cases + Markdown report (see scripts/README.md)
```

`npm test` reports **85 tests**: 65 `test(...)` blocks, 17 correctness sub-tests, and 3 helper files. Node's default file patterns include every `.js` file under `test/`, so it also loads `support/inMemory.js`, `support/http.js` and `correctness/runCases.js` as if they were test files. They contain no tests and always pass, but each adds 1 to the count.

**No MySQL is needed.** The tests build the real app (`createApp`, real services, real middleware, real JWTs) but swap the MySQL repositories for in-memory ones from [support/inMemory.js](support/inMemory.js). This is possible because the app receives its dependencies from outside (see `src/container.js`). Each test builds its **own new app**, so tests never affect each other.

| File | Tests | What it checks |
|---|---|---|
| [support/inMemory.js](support/inMemory.js) | — | In-memory repositories, test data, app factory, controllable clock |
| [support/http.js](support/http.js) | — | Login and auth-header helpers |
| [correctness/](correctness/) | 1 (+17 sub-tests) | Hand-calculated recommendation cases (stage I correctness target) |
| [scoring.test.js](scoring.test.js) | 7 | Scoring strategies, threshold, ordering, strategy registry |
| [recommender.test.js](recommender.test.js) | 7 | `RecipeRecommender` on its own |
| [tenant-isolation.test.js](tenant-isolation.test.js) | 7 | One household can't reach another's data |
| [roles.test.js](roles.test.js) | 6 | Owner vs member permissions |
| [settings-effect.test.js](settings-effect.test.js) | 3 | One household's settings don't affect another |
| [registration.test.js](registration.test.js) | 5 | Sign-up creates an isolated new household |
| [invites.test.js](invites.test.js) | 7 | Invite codes: joining, one-time use, expiry, revoking |
| [public-catalog.test.js](public-catalog.test.js) | 7 | Shared public recipes |
| [rate-limit.test.js](rate-limit.test.js) | 6 | Brute-force protection on login and sign-up |
| [stateless.test.js](stateless.test.js) | 2 | Several API instances behave as one (horizontal scaling) |
| [config.test.js](config.test.js) | 2 | Environment variable config |
| [demo-mode.test.js](demo-mode.test.js) | 5 | Demo mode, `TRUST_PROXY`, DB init plan |

---

## support/inMemory.js

The test environment. It provides fake repositories with the **same methods as the MySQL ones** in `src/repositories/`, plus ready-made test data.

### `class InMemoryRecipeRepository`

Stores recipes as `{ householdId, recipe }` in an array. `householdId === null` means a public recipe. Takes the list of staple names in its constructor.

- **`add(householdId, name, ingredients, details)`**: a helper used only by tests to set up data. Creates a `Recipe` with the next id and marks it public when `householdId` is `null`. Returns the recipe.
- **`#visible(householdId, includePublic)`** (private): the household's recipes, plus public ones if `includePublic` is set. The in-memory version of SQL's `visibleTo` condition.
- **`findIngredientNames(householdId, includePublic)`**: unique ingredient display names from visible recipes, sorted.
- **`findCandidatesByIngredients(householdId, available, includePublic)`**: visible recipes that share at least one ingredient with `available`.
- **`findAllByHousehold(householdId)`**: the household's own recipes, sorted by name.
- **`findById(householdId, id)`**: one of the household's own recipes, or `null`.
- **`findPublicById(id)`**: one public recipe, or `null`. (`#visible(undefined, true)` matches public recipes only, because no household has id `undefined`.)
- **`searchPublic({ query, category, limit, offset })`**: name search that ignores case, optional category filter, sort by name, then page.
- **`findPublicCategories()`**: `[{ name, count }]` per category, sorted.
- **`create(householdId, { name, ingredients, instructions })`**: same as `add`.
- **`delete(householdId, id)`**: removes the recipe only if it belongs to that household. Returns `true`/`false`.

### `class InMemorySettingsRepository`

- **`findByHousehold(householdId)`**: saved settings, or `HouseholdSettings.defaults(householdId)`.
- **`save(settings)`**: stores them in a `Map`.

### `class InMemoryUserRepository`

- **`addHousehold(name, id?)`**: registers a household name and returns its id (auto-incrementing unless an id is given).
- **`emailTaken(email)`**: whether a user already has this email.
- **`add(user)`**: adds a user and returns the new id. Throws `ConflictError` on a duplicate email, like MySQL's `UNIQUE` constraint.
- **`#view(user)`** (private): adds `householdName`, like the SQL join with `households`.
- **`findByEmail(email)`**, **`findById(id)`**, **`findByHousehold(householdId)`**: lookups that return the same shape as `UserRepository`.

### `class InMemoryHouseholdRepository`

Shares the user and settings repositories it is given, so new users and settings show up everywhere.

- **`createWithOwner({...})`**: checks the email is free, creates a household, an owner user and default settings. Returns the user id.
- **`joinWithInvite({ code, now, ... })`**: returns `null` if the code is unknown, used or expired. Otherwise adds a `member` user and marks the invite used.
- **`createInvite({...})`**: stores the invite.
- **`listActiveInvites(householdId, now)`**: unused, unexpired invites of the household, newest first.
- **`revokeInvite(householdId, code)`**: deletes an unused invite that belongs to the household. Returns `true`/`false`.

### Test data (exports)

| Export | Contents |
|---|---|
| `DEMO_PASSWORD` | `'demo123'` (`DEMO_HASH` is its bcrypt hash) |
| `STAPLES` | `['Oil', 'Salt']` |
| `HH` | household ids: `PETRAICIAI: 1`, `KAZLAUSKAI: 2` |
| `USERS` | `jonas` (owner, 1), `ona` (member, 1), `rasa` (owner, 2), `tomas` (member, 2), with emails like `jonas@petraiciai.test` |
| `PUBLIC_RECIPES` | 3 public recipes: Chicken Fried Rice, Pancakes, Beef Stroganoff (with categories) |
| `TEST_JWT` | a test JWT secret, valid for 1 h |

`SHARED_RECIPES` (internal): 12 recipes that **both** households get (Chicken Stew, Thin Pancakes, Roast Chicken…). Because both households start with the same recipes, any later difference in their results can only come from settings or isolation.

### `seededRepositories({ withPublic = false })`

Builds a complete fake database:

- both households get the 12 shared recipes;
- Petraitis also gets **Potato Dumplings**, and Kazlauskas gets **Cold Beetroot Soup**, one private recipe each, used to prove isolation;
- with `withPublic: true`, the 3 public recipes are added (with instructions `"How to make <name>."`);
- the 2 households and 4 users;
- empty settings (so defaults apply), an invites store, and a `MemoryRateLimitStore`.

Returns `{ recipes, users, settings, households, rateLimits }`, the same shape `buildContainer` expects.

### `buildTestApp(repositories = seededRepositories(), { demoMode, clock })`

Builds the **real** Express app on top of the given repositories (via `buildContainer` + `createApp`). Passing the **same** `repositories` to two calls gives two "API instances" sharing one "database" (used in `stateless.test.js` and `rate-limit.test.js`).

### `testClock(startIso = '2026-12-11T10:00:00Z')`

A fake clock. It returns a function that gives a fixed time, plus **`clock.advance(ms)`** to move time forward. Lets tests check invite expiry and rate-limit windows instantly instead of waiting days.

### `set(...names)`

Shorthand for `new IngredientSet(names)`.

---

## support/http.js

- **`loginAs(app, userKey)`**: logs in as one of the `USERS` (`'jonas'`, `'ona'`, `'rasa'`, `'tomas'`) through the real `/api/auth/login` and returns the JWT. Throws if the login fails, so a broken login shows up immediately with a clear message.
- **`bearer(token)`**: returns `{ Authorization: 'Bearer <token>' }` for supertest's `.set(...)`.

---

## correctness/

Checks the stage I correctness target: **the system's recommendations match results calculated by hand.**

### cases.json

17 cases (`K01`–`K17`), each with: `settings` (strategy, threshold, public catalogue off), `input` ingredients, the `expected` recipes and percentages **in order** (each with a `calc` note showing the hand calculation, e.g. `"Ch,R,O / 4"`), and whether a `warning` is expected. Error cases have `expectedError` (HTTP status) instead.

| ID | What it covers |
|---|---|
| K01 | **The main scenario:** Chicken, Rice, Onion vs Chicken Stew = 3/4 = **75 %**, ranked first |
| K02 | Normal case, Mac and Cheese not shown |
| K03 | Equal score and equal missing count, so the order is by name |
| K04 / K05 | "chicken, potatoes, carrots" with `ratio` vs `ignore_staples` (Roast Chicken 60 % → 100 %) |
| K06 / K07 | Thin Pancakes with `ratio` vs `ignore_staples` |
| K08 / K09 | Threshold 60 % includes exactly 60 %; 61 % shows nothing |
| K10 / K11 | 2/3 = 66.67 %: included at 66 %, excluded at 67 % (whole-number arithmetic, no rounding errors) |
| K12 | Case, spaces and duplicates in the input don't matter |
| K13 | An unknown ingredient gives no results (not an error) |
| K14 / K15 | Many recipes: full ordering by score, then missing count, then name, under both strategies |
| K16 / K17 | Empty list, or only spaces, gives HTTP 400 |

All cases use the **Petraitis** recipes with the public catalogue **off**, so the expected results don't depend on the ~790 imported public recipes.

> Note: the `about` text in `cases.json` mentions `database/seed.sql`; the file is now called `seed-demo.sql`.

### runCases.js

The engine that runs the cases. It is shared by the unit test and `scripts/correctness-report.js`, and can run either **in-process** or **against a live server with MySQL**.

- **`CASES`**: the `cases` array loaded from `cases.json`.
- **`inProcessClient()`**: a client that runs the cases against `buildTestApp()` using supertest. Labelled "in-process (Express + in-memory repositories)". supertest and the test app are loaded with dynamic `import()` only when needed, so live mode doesn't load test-only code.
- **`liveClient(baseUrl)`**: a client that runs the cases against a real running API using `fetch`. Labelled "running system … (MySQL)".
- **`supertestTransport(request, app)`** (internal): `{ post, put, get }` built on supertest. Each returns `{ status, body }`.
- **`fetchTransport(baseUrl)`** (internal): the same `{ post, put, get }` interface built on `fetch`. Because both transports look the same, `runAll` doesn't need to know which one it is using.
- **`runAll(client)`**: logs in as Jonas (Petraitis owner) and **saves the current settings**. For each case it applies the case's settings with `PUT /settings`, sends `POST /recommendations` with the case input, and compares the result. In `finally` it **puts the original settings back**, which matters in live mode against a real database. Returns one outcome per case.
- **`compare(c, res)`** (internal): turns a response into `{ case, status, actual, warning, passed, diff }`:
  - for error cases: passes if the HTTP status equals `expectedError`;
  - otherwise: passes only if the **list of `{name, percent}` is identical, in order** to the expected list **and** whether a warning appeared matches `c.warning`. `diff` explains what didn't match.
- **`fmt(list)`**: formats results as `Chicken Stew 75 %, …`, or `(empty)`.

### correctness.test.js

One `node:test` test that runs `runAll(inProcessClient())` and creates a **sub-test for each case** (`K01 …`, `K02 …`), so a failure points to the exact case and shows its `diff`. It finally checks that the number of passed cases equals `CASES.length`.

---

## scoring.test.js

Unit tests for the domain logic (no HTTP). They use a `Thin Pancakes` recipe: Flour, Milk, Eggs, Oil, Salt, with staples Oil and Salt.

| Test | What it checks |
|---|---|
| ratio: every ingredient is counted | Flour+Milk+Eggs = 3/5 = **60 %**, missing `oil`, `salt` |
| ignore_staples: staples are not counted | same input = 3/3 = **100 %**, `counted = 3`, `ignored = oil, salt` |
| recipe made only of staples | "Brine" (Salt, Oil) with Salt = 50 %, so the fallback counts everything |
| threshold without floating-point error | 7/10 passes `meetsThreshold(70)` but not `71` |
| ordering | 2/3 ranks above 1/2; on a tie (1/2 vs 2/4) the one with fewer missing comes first: `A, B, C` |
| registry: unknown / duplicate | default ids are `ratio`, `ignore_staples`; `get('magic')` throws `ValidationError`; registering `ratio` twice throws |
| registry: adding a strategy | a new `protein` strategy registers without changing the existing ones (open/closed principle) |

---

## recommender.test.js

Tests `RecipeRecommender` on its own, with a **minimal fake** recipe repository defined in the file (it only has `findCandidatesByIngredients`) and the shared `InMemorySettingsRepository` (defaults: 50 %, `ratio`).

- **`makeRecommender(recipes)`** (helper): builds a recommender over the given recipes for household 1 and returns `{ recommend(ingredients) }`.

| Test | What it checks |
|---|---|
| Normal case | Chicken Stew 75 % shown, Mac and Cheese hidden, **no warning** (75 % ≥ 60 %) |
| Edge case | 2/3 (**66**) ranks above 2/4 (**50**); a warning appears because 50 < 60 |
| Error: empty list | `[]`, `['  ']` and `undefined` are all rejected with `ValidationError` |
| Quality scenario | 3/4 = 75 %, missing `['carrots']` |
| Equal scores | 1/2 ranks above 2/4 (fewer missing) |
| Below 50 % | 1/4 is excluded |
| Case and spaces | `'  PASTA '`, `'cheese'` matches Pasta, Cheese = 100 % |

---

## tenant-isolation.test.js

**Security tests for the SaaS model:** one household must never see or change another's data.

| Test | Expected |
|---|---|
| no token | 401 |
| forged token (signature not valid) | 401 |
| Jonas uses Kazlauskas's household id in the URL: read recipes, search, change settings, create recipe | **403** for every one |
| Jonas puts a Kazlauskas recipe id under **his own** household URL: read / delete | **404** for both (it doesn't even reveal that the recipe exists); afterwards Rasa still sees the recipe (200) |
| searching with Cold Beetroot Soup's ingredients | the other household's recipe never appears |
| ingredient list | contains Petraitis's `Sour Cream`, not Kazlauskas's `Beetroot` |
| `householdId` sent in the request body | ignored: the recipe is created in the caller's own household and Kazlauskas doesn't get it |

---

## roles.test.js

Owner vs member permissions within the Petraitis household.

| Test | Expected |
|---|---|
| member (Ona) can search and read settings | 200 |
| member changes settings | 403; owner (Jonas) does the same → 200, value saved |
| member creates or deletes a recipe | 403 |
| owner creates then deletes a recipe | 201 then 204. Input `['Potatoes', 'Onion', 'potatoes', ' ']` is saved as `['Potatoes', 'Onion']` (duplicates differing only in case and blanks removed) |
| invalid settings: `0`, `101`, `55.5`, unknown strategy | 400 each |
| wrong password | 401 |

---

## settings-effect.test.js

Shows that **settings are per tenant**: both households start with the same recipes, so they give the same results until one of them changes its settings.

- **`search(app, token, hh, ingredients)`** (helper): `POST /recommendations` for a household.
- **`summary(res)`** (helper): results as `"Name N%"` strings.

| Test | What it checks |
|---|---|
| Petraitis switches to `ignore_staples` | Flour, Milk, Eggs: before, both households get `Thin Pancakes 60%, Cheese Omelette 50%`. After, Petraitis gets `100%, 66%` and **Kazlauskas is unchanged** |
| Kazlauskas raises the threshold to 75 % | Kazlauskas now shows only `Chicken Stew 75%`; **Petraitis still shows all three** |
| response includes settings | the recommendation response contains the settings that were applied |

---

## registration.test.js

Self-service sign-up (`POST /api/auth/register`). `NEW_USER` is Mia Novak with the email `Mia@Example.com` (deliberately mixed case).

| Test | What it checks |
|---|---|
| registration creates a household | 201; email saved lowercase; role `owner`; new household id (not 1 or 2); default settings; the new owner can change settings |
| log in afterwards | the right password → 200, a wrong one → 401 |
| new household is isolated | 403 for Petraitis's data; its own recipe list is empty |
| duplicate email | `MIA@example.com` again → **409** (emails are case-insensitive); a demo user's email → 409 |
| invalid input | bad email, short password, password over 72 bytes (`'ą' × 37` = 74 bytes in UTF-8), blank name, missing household name, name over 100 characters → 400 each |

---

## invites.test.js

Joining an existing household with an invite code (`POST /api/auth/join`).

- **`joiner(inviteCode, email)`** (helper): request body for a new user called "Lina".
- **`ownerInvite(app)`** (helper): Jonas creates an invite, the test checks it looks like `XXXX-XXXX-XXXX` (only allowed characters), and the helper returns `{ jonas, code }`.

| Test | What it checks |
|---|---|
| join as member | the code is accepted **lowercase with spaces instead of dashes**; 201, role `member`, Petraitis household; sees the household recipes and appears in the members list |
| joined member's permissions | changing settings, creating invites or listing invites → 403 |
| one-time use | second use → 400 "Invalid or expired invite code." |
| expiry | `testClock` moved forward 7 days + 1 s → 400 |
| revoke | the invite list goes 1 → 0; revoking → 204; the code no longer works |
| another household's owner | Rasa can't create invites for Petraitis (403) or revoke a Petraitis code through her own household (404); the code still works afterwards |
| bad input | too short / unknown code → 400; an email that's already used → 409; **a failed join doesn't use up the code** (it still works afterwards) |

---

## public-catalog.test.js

The shared public recipes. Every test uses `seededRepositories({ withPublic: true })`.

- **`app()`** (helper): a new app with public recipes.
- **`names(res)`** (helper): the recipe names in a recommendation response.

| Test | What it checks |
|---|---|
| browsing without login | `?q=pan` finds `Pancakes`; the list has **no** instructions, the detail view has them and `isPublic: true`; categories are `Beef, Chicken, Dessert` |
| a household recipe through the catalogue | 404 (private recipes never leak through the public API) |
| both households find public recipes | Chicken, Rice, Eggs finds Chicken Fried Rice at 60 % (3/5), `isPublic: true`, for Jonas and for Rasa |
| turning off the public catalogue | after Petraitis turns it off, only their results lose `Pancakes`, and `Soy Sauce` disappears from their ingredient list; Kazlauskas still sees it |
| deleting a public recipe through the household API | 404; the recipe is still in the catalogue |
| owner adds a recipe with instructions | instructions are trimmed; `isPublic: false`; 5001 characters → 400 |
| `includePublicRecipes: 'taip'` | 400 (must be a real boolean) |

---

## rate-limit.test.js

Brute-force protection (`src/security/RateLimiter.js`). The limits are read from `RATE_LIMITS`, so the tests stay correct if the numbers change.

- **`login(app, email, password)`** (helper): `POST /api/auth/login`.

| Test | What it checks |
|---|---|
| 10 failed logins for one email | the next attempt → 429 with `Retry-After` **even with the right password**; another account (Ona) still logs in |
| the block lifts | after `clock.advance(15 min)` the right password works again |
| successful logins aren't counted | 15 successful logins in a row all return 200 |
| per-IP limit | 30 failed logins with different emails from one IP → the next one is 429 |
| sign-up limit | 10 registrations, then a `join` → 429 (registering and joining share one limit) |
| two instances sharing one store | failed logins split between instances A and B → **both** block. Limits work across containers because the counter is stored in the shared database, not in one server's memory |

---

## stateless.test.js

Proves the API keeps **no state in a server's memory**, so it can run as several containers behind a load balancer.

| Test | What it checks |
|---|---|
| token from instance A works on B | Jonas logs in on A and changes the threshold to 75 % on A; B accepts the token (same JWT secret) and **uses the 75 % threshold**, because it reads settings from the shared "database" |
| the same request twice | two identical searches return identical results |

---

## config.test.js

`loadConfig()` from `src/config/env.js`, given plain objects instead of `process.env`.

| Test | What it checks |
|---|---|
| reads env variables | `DB_HOST`, `PORT` (as a number), `DB_PASSWORD` are read correctly |
| refuses to start | an empty environment → error listing `DB_USER, DB_NAME, JWT_SECRET`; a JWT secret shorter than 16 characters → error |

---

## demo-mode.test.js

Demo mode, proxy setting and database initialisation.

| Test | What it checks |
|---|---|
| `GET /api/config` | returns `{ demoMode: true }` or `{ demoMode: false }` depending on how the app was built |
| `DEMO_MODE` | on **only** for the exact string `'true'` (`'yes'` → off) |
| `TRUST_PROXY` | default `1`; `'2'` → 2; `'false'` → false; `'lots'` → error |
| fresh database | `initPlan` without demo mode: `schema.sql`, `public-recipes.sql`, migrations; with demo mode, `seed-demo.sql` is added before the migrations |
| existing database | with `--if-empty`, the base files are **skipped** (`skippedBase: true`); migrations still run, sorted by name, and non-`.sql` files (`README`) are ignored |
