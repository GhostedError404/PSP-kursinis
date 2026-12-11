# `backend/scripts`: what each script and function does

These are command-line helpers that you run by hand or from npm. They are not part of the running server. Each one is an ES module (`import`/`export`, top-level `await`) and is started with `node`.

| File | npm command | What it is for |
|---|---|---|
| [db-init.js](db-init.js) | `npm run db:init` | Creates the database and runs the SQL files |
| [seed-large.js](seed-large.js) | `npm run seed:large` | Adds large fake households for performance tests |
| [benchmark.js](benchmark.js) | `npm run bench` | Measures recommendation response time and writes a report |
| [correctness-report.js](correctness-report.js) | `npm run test:correctness` | Checks the matching results against hand-calculated cases and writes a report |
| [demo-saas.js](demo-saas.js) | `node scripts/demo-saas.js` | Console demo of tenant isolation, roles and per-household settings |
| [catalog/build-public-catalog.js](catalog/build-public-catalog.js) | `node scripts/catalog/build-public-catalog.js` | Builds `database/public-recipes.sql` from TheMealDB |
| [catalog/ingredientMap.js](catalog/ingredientMap.js) | (used by the catalog builder) | Ingredient synonyms and the list of staple ingredients |

Typical order: `db:init`, then `seed:large`, then `bench`. `test:correctness` doesn't need a database unless you pass `--api`.

---

## db-init.js

Sets up the MySQL database. It creates the database if it doesn't exist, then runs the SQL files in `database/` in the right order.

**Options**

- `--if-empty`: skips the base schema and data if the database is already initialised (that is, the `households` table exists). Migrations still run. This is useful when a container starts, so a restart doesn't wipe the data.
- Environment variable `DATABASE_DIR`: where to look for the SQL files. The default is `../../database/`, relative to this script.

**Main flow (no named functions)**

1. `loadConfig()` (from `src/config/env.js`) reads the DB connection settings and `demoMode` from `.env` or the environment.
2. Opens a single `mysql2` connection with `multipleStatements: true`, so a whole `.sql` file can be sent in one query, and `charset: utf8mb4`. TLS is turned on when `db.ssl` is set.
3. Runs `CREATE DATABASE IF NOT EXISTS … utf8mb4_unicode_ci`, then `USE` on that database.
4. Runs `SHOW TABLES LIKE 'households'` to find out whether the database is already initialised.
5. Calls `initPlan(...)` (from `src/db/initPlan.js`), which decides which files to run:
   - Base files: `schema.sql` and `public-recipes.sql`, plus `seed-demo.sql` when demo mode is on. These are skipped only when `--if-empty` was given and the database is already initialised.
   - Every `*.sql` file in `migrations/`, sorted by name (`001_…`, `002_…`).
6. Runs each file in turn and logs `Executed: <file>`.
7. Always closes the connection (`finally`).

---

## seed-large.js

Fills the database with generated data for performance testing. For each size in `BENCH_SIZES` (default `1000,5000,10000`) it creates one household with that many recipes and an owner account named `bench<size>@test` (password `demo123`).

### Constants

- `SIZES`: the recipe counts to generate, read from the `BENCH_SIZES` environment variable.
- `INGREDIENT_COUNT = 300`: how many fake ingredients to create.
- `DEMO_HASH`: a ready-made bcrypt hash of `demo123`, so the script doesn't need to call bcrypt.

### `rng(seed)`

Returns a small **seeded pseudo-random number generator**. It is a linear congruential generator with the classic constants `1664525` and `1013904223`. `>>> 0` keeps the state an unsigned 32-bit integer.

- **Input:** a numeric seed. The script uses the household size, so each size always gets the same data.
- **Output:** a function that returns a number in `[0, 1)` each time it is called.
- **Why not `Math.random()`:** a fixed seed produces the same dataset on every run, so benchmark results can be compared fairly.

### Main flow

1. Inserts `Bench ingredient 001` … `Bench ingredient 300` with `INSERT IGNORE` (already-existing rows are skipped), then reads back their ids sorted by name.
2. For each size:
   - If `bench<size>@test` already exists, **deletes that user's household**, so the run starts from scratch. This relies on the schema's foreign-key cascades to remove its recipes and users.
   - Creates the household, its owner user and a default `household_settings` row.
   - Generates the recipes in **batches of 1000** using bulk `INSERT … VALUES ?`. It reads the new ids from `insertId + i` (MySQL gives consecutive ids within one multi-row insert).
   - Gives each recipe **4–8 distinct ingredients**. Picking with `random() ** 2` makes low-numbered ingredients far more likely, so `Bench ingredient 001–005` are the most common. The benchmark uses exactly those as input, which makes it the worst case (the most matching recipes).
   - Inserts all recipe–ingredient links for the batch in one query.
3. Always closes the DB pool (`finally`).

---

## benchmark.js

Measures how fast the recommendation endpoint answers for households of different sizes, then writes `docs/rezultatai/time-behaviour.md`. This tests the stage I target: with **10,000 recipes and 5 ingredients**, results come back within **2 s**.

Run `seed-large.js` first, and have the API running.

**Options:** `--api <url>` (default `http://127.0.0.1:8080`), `--runs <n>` (default 30), and the `BENCH_SIZES` environment variable (it must match what you seeded).

### Constants

- `WARMUP = 3`: requests sent before measuring starts, so caches and connection pools are warm.
- `LIMIT_MS = 2000`: the target response time.
- `INPUT`: the 5 most common generated ingredients (`Bench ingredient 001–005`).

### `arg(name, fallback)`

A tiny command-line option reader. It finds `name` in `process.argv` and returns the value after it, or `fallback` if the option isn't there.

### `call(method, path, body, token)`

A wrapper around `fetch` for JSON requests to the API.

- Sends a JSON body when one is given, and an `Authorization: Bearer <token>` header when a token is given.
- Parses the JSON response.
- **Throws** if the status isn't 2xx, with the method, path, status and the API's `error` message. A failed request therefore stops the benchmark instead of being timed as if it had worked.
- Returns the parsed body.

### `percentile(sorted, p)`

Returns the `p`-th percentile of an **already sorted** array using the nearest-rank method: `ceil(p/100 · n) − 1`, kept within the array's bounds. Used for p50 (median) and p95.

### Main flow

1. For each size: logs in as `bench<size>@test`, fetches the household's recipes (to report the real count), and builds the recommendations URL.
2. Sends `WARMUP` unmeasured requests, then `RUNS` measured ones. Each is timed with `performance.now()` on the client, from sending the request until the full JSON has arrived. So the time includes HTTP, Express, MySQL and nginx when running in Docker.
3. Records per size: real recipe count, number of results shown, p50, p95, max, and how many runs finished within 2 s.
4. Judges success on the 10,000 size (or the largest size if 10,000 wasn't run): **p95 ≤ 2000 ms and every run within 2 s**.
5. Writes a Markdown report with the date, API, machine details (CPU, cores, RAM, OS), method, results table and conclusion to `docs/rezultatai/time-behaviour.md`.
6. Exits with code `0` if the target was met and `1` if not, so it can be used in CI.

---

## correctness-report.js

Runs the hand-calculated test cases from `backend/test/correctness/cases.json` and writes a report. This tests the stage I correctness target:

1. Case **K01**: the recipe "Chicken, Rice, Onion, Carrots" with input "Chicken, Rice, Onion" scores **75 %** and is ranked first.
2. **Every** case matches the hand calculation: recipes, percentages, order and warnings.

**Modes**

- No options: **in-process** mode. The app runs inside the same Node process (`inProcessClient()`), so no server or MySQL is needed. Report: `docs/rezultatai/correctness.md`.
- `--api <url>`: **live** mode against a running server with a real database (`liveClient(url)`). Report: `docs/rezultatai/correctness-mysql.md`.

**Main flow (no named functions; the helpers come from `test/correctness/runCases.js`)**

1. Picks the client from the options above.
2. `runAll(client)` runs every case and returns outcomes with `passed`, `actual`, `status` and `diff`.
3. Counts the passes and works out the pass rate.
4. Checks K01 separately: it must pass **and** its first result must be exactly 75 %.
5. Builds one table row per case: ID, title, settings (scoring strategy, minimum match %, public catalogue on/off), input, expected result, actual result, and ✅ or ❌ with the difference. Cases that are expected to fail compare HTTP status codes instead of results. `fmt` formats a result list as `Name 75 %, …`.
6. Writes the report, prints a summary and each failing case, and exits `0` on success or `1` on failure.

---

## demo-saas.js

A console demonstration of the app's multi-tenant (SaaS) features, run against a live API. It is meant for presentations. It needs the demo data from `seed-demo.sql` (demo mode), because it logs in as the demo users **Jonas** (owner) and **Ona** (member) from the Petraitis household and **Rasa** from the Kazlauskas household.

**Option:** `--api <url>` (default `http://localhost:8080`).

### `call(method, path, body, token)`

The same idea as in `benchmark.js`, but it **never throws**. It returns `{ status, servedBy, body }`, because the demo *wants* to show rejected requests (403, 401 and so on). `servedBy` is the `x-served-by` response header, which names the container that handled the request. If the response isn't valid JSON, `body` is `null`.

### `login(email)`

Logs in with password `demo123` and returns the response body (`token` and `user`).

### `show(label, res)`

Prints one line: the label, the HTTP status, and the API's error message if there is one.

### `list(res)`

Turns a recommendations response into a short line: the first 5 results as `Name 75 %`, with `*` marking public-catalogue recipes, plus `… (N in total)` if there are more. Prints `(none)` when there are no results.

### Main flow: five demo sections

1. **Login**: logs in all three users and prints their names, households and roles.
2. **Tenant isolation**: Jonas tries to read the other household's recipes, change its settings, and open one of its recipes through his own household's URL, and then a request is sent with no token at all. Every one of these should be refused.
3. **Roles**: Ona (member) tries to change settings and add a recipe, which should be refused. Jonas (owner) saves the settings unchanged, which should succeed.
4. **Per-tenant settings**: searches with `Flour, Milk, Eggs` in both households, switches only the Petraitis scoring strategy to `ignore_staples`, then searches again. The Petraitis results change and the Kazlauskas results don't.
5. **Load balancing**: prints which container served the request.

At the end it **puts the Petraitis settings back** to what they were before the demo.

---

## catalog/ingredientMap.js

The data used to standardise ingredient names in the public catalogue. It has no functions of its own, only data and two exports.

- `groups` (internal): an object mapping a **canonical name** to a list of **lowercase variants** found in TheMealDB, e.g. `Sugar: ['sugar', 'caster sugar', 'granulated sugar', …]` or `Coriander: ['coriander', 'cilantro', …]`. This is how "cilantro" and "coriander" become the same ingredient for matching.
- `INGREDIENT_MAP` (export): a `Map` from **variant to canonical name**, built by turning `groups` inside out with `flatMap`. Example: `INGREDIENT_MAP.get('scallions') === 'Spring Onions'`.
- `STAPLES` (export): a `Set` of ingredients that almost every kitchen has (`Salt`, `Oil`, `Water`, `Black Pepper`). These get `is_staple = TRUE` in the database, which the `ignore_staples` scoring strategy relies on.

To add a synonym, add the lowercase variant to the right group, then rebuild the catalogue.

---

## catalog/build-public-catalog.js

Builds `database/public-recipes.sql`: the shared recipe catalogue (`household_id = NULL`) that every household can see. It downloads every meal from TheMealDB, cleans the data, merges ingredient synonyms, and writes plain SQL. **It never connects to a database.** The SQL is loaded later by `db-init.js`.

**Usage**

- `node scripts/catalog/build-public-catalog.js`: downloads live data.
- `node scripts/catalog/build-public-catalog.js --from meals.json`: uses a saved JSON array of TheMealDB meal objects instead (offline, repeatable).

### Constants

- `API`: TheMealDB's "search by first letter" endpoint.
- `OUT`: the output path, worked out from the script's own location, so it doesn't depend on the current directory.
- `MAX`: maximum field lengths (name 150, ingredient 100, measure 200, instructions 10,000, URL 500), so values fit the database columns.

### `download()`

Fetches the whole TheMealDB catalogue. The free API has no "list all" endpoint, so it searches once for each letter `a`–`z`, one request at a time. It removes duplicates by `idMeal` using a `Map` and throws on any HTTP error, so a partial catalogue is never written. Returns an array of raw meal objects.

### `clean(value, max)`

Cleans a **single-line** text field: converts `null`/`undefined` to `''`, collapses all whitespace (including newlines) to single spaces, trims, and cuts to `max` characters.

### `cleanText(value, max)`

Cleans a **multi-line** text field such as instructions: changes `\r\n` to `\n`, reduces 3 or more newlines to one blank line, trims, and cuts to `max`. Line breaks are kept.

### `titleCase(s)`

Capitalises the first character (`"chicken thighs"` → `"Chicken thighs"`). Passing the `'en'` locale keeps the result the same on every machine.

### `collationKey(s)`

Makes a comparison key that ignores case and accents: Unicode NFD splits off accent marks, `\p{M}` removes them, and the result is lowercased. `"Purée"` and `"puree"` give the same key. This copies how MySQL's case-insensitive `utf8mb4_unicode_ci` collation compares names, so two names that look different here but that MySQL would treat as the same are merged before they reach the database.

### `safeUrl(u)`

Returns the URL (cut to 500 characters) only if it starts with `https://` and contains no spaces, quotes or `<>`. Otherwise it returns `null`. This keeps broken or harmful links out of the frontend.

### `toRecipe(meal)`

Converts one raw TheMealDB meal into the app's recipe format:

- Reads `strIngredient1–20` and `strMeasure1–20`, skipping empty slots.
- Swaps each ingredient for its canonical name from `INGREDIENT_MAP`, or uses the title-cased original if there is none.
- When a name was swapped, the original variant is added to the measure (`"200g caster sugar"`), so that detail isn't lost.
- Merges ingredients that end up with the same `collationKey` and joins their measures with `"; "`.
- Returns `{ name, category, instructions, imageUrl, sourceUrl, ingredients: [{ name, measure }] }`. If the source link is missing or invalid, `sourceUrl` falls back to the meal's TheMealDB page.

### Main flow

1. Loads meals with `--from` or `download()`.
2. Converts them with `toRecipe`, drops recipes with no name or no ingredients, and sorts by name so the output is the same every run and git diffs stay clean.
3. Collects the unique ingredient names (by `collationKey`).
4. Writes the SQL. Every value is escaped with `mysql.escape`, which prevents SQL injection.
   - `SET NAMES utf8mb4;`
   - One `INSERT IGNORE INTO ingredients …` with an `is_staple` flag for each ingredient, then an `UPDATE` that sets `is_staple = TRUE` on staples that already existed (rows that `INSERT IGNORE` skipped).
   - For each recipe: `INSERT INTO recipes (household_id = NULL, …)`, then `SET @r = LAST_INSERT_ID();`, then `INSERT IGNORE INTO recipe_ingredients` with each ingredient id looked up by name using a subquery.
5. Prints the number of recipes, unique ingredients, and how many of those are canonical names from the map.

Note: the recipe inserts aren't guarded the way the ingredient inserts are, so running the generated SQL twice on the same database creates duplicate public recipes. `db-init.js --if-empty` avoids this by running it only once.
