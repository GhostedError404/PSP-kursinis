# `database/`: what each SQL file does

The MySQL schema and data for Recipe Match. These are plain SQL files. They are **not** run by MySQL's Docker image itself. They are run by [backend/scripts/db-init.js](../backend/scripts/db-init.js), which the API container calls every time it starts:

```sh
node scripts/db-init.js --if-empty && node src/server.js     # backend/Dockerfile and Dockerfile
```

| File | Lines | Purpose | When it runs |
|---|---|---|---|
| [schema.sql](schema.sql) | 63 | Creates the core tables (**drops existing ones first**) | Fresh database only |
| [public-recipes.sql](public-recipes.sql) | ~10,800 | 790 public recipes and ~680 ingredients from TheMealDB | Fresh database only |
| [seed-demo.sql](seed-demo.sql) | 120 | 2 demo households, 4 demo users, 14 recipes | Fresh database **and** `DEMO_MODE=true` |
| [migrations/001_registration.sql](migrations/001_registration.sql) | 22 | Tables for invite codes and rate limiting | **Every** start (written so it is safe to run again) |

The order comes from `initPlan()` in [backend/src/db/initPlan.js](../backend/src/db/initPlan.js): `schema.sql` → `public-recipes.sql` → (`seed-demo.sql`) → `migrations/*.sql` sorted by name.

Requires **MySQL 8.0.19 or newer** (Docker uses `mysql:8.4`): `CHECK` constraints need 8.0.16, and the backend's `INSERT … AS new ON DUPLICATE KEY UPDATE` syntax needs 8.0.19.

---

## Data model

```
households 1───* users               (role: owner | member)
     │ 1───1 household_settings      (matching settings per household)
     │ 1───* household_invites       (invite codes)
     │ 1───* recipes ───* recipe_ingredients *─── ingredients
     │          ▲
     │          └── household_id NULL = public catalogue recipe
rate_limit_hits                      (on its own: login/sign-up counters)
```

**Multi-tenancy:** every row that belongs to a household has a `household_id`. The backend always filters by the `household_id` taken from the user's JWT. Recipes with `household_id IS NULL` are the **shared public catalogue**, which households see only when `include_public_recipes` is on.

**Ingredients are shared by everyone:** `ingredients` has no `household_id`. "Chicken" is a single row used by every household's and every public recipe. That is what lets the search compare recipes by ingredient id.

**Deleting cascades:** deleting a household automatically deletes its users, settings, invites, recipes and those recipes' ingredient links (`ON DELETE CASCADE`).

**Text and comparisons:** every table is `utf8mb4` / `utf8mb4_unicode_ci`. This means full Unicode (Lithuanian letters such as *ė*, *ą*, and emoji), and text comparisons that **ignore case and accents**. `'chicken' = 'Chicken'`, and the `UNIQUE` index on `ingredients.name` won't allow both "Purée" and "puree". The catalogue builder relies on this.

---

## schema.sql

Creates the core tables. **It is destructive:** it first runs `DROP TABLE IF EXISTS` on every table, children before parents so foreign keys don't block the drops. It also drops the two migration tables (`household_invites`, `rate_limit_hits`), so a reset is complete. That is why `db-init.js --if-empty` skips this file when the database already has data.

`SET NAMES utf8mb4;` at the top makes sure the connection sends text as UTF-8 (repeated at the top of every file).

### `households`

| Column | Type | Notes |
|---|---|---|
| `id` | INT UNSIGNED, auto-increment, PK | the tenant id |
| `name` | VARCHAR(100) | e.g. "Petraitis family" |

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | INT UNSIGNED, auto-increment, PK | goes into the JWT `sub` |
| `household_id` | INT UNSIGNED, FK → households, cascade | every user belongs to exactly one household |
| `email` | VARCHAR(150), **UNIQUE** | stored lowercase by the backend; the unique index also prevents duplicates when two sign-ups arrive at once (`ER_DUP_ENTRY` → HTTP 409) |
| `password_hash` | VARCHAR(100) | bcrypt hash (60 characters), never the password |
| `display_name` | VARCHAR(100) | |
| `role` | ENUM('owner','member'), default `member` | owners can change recipes, settings and invites |

> ENUM values sort by their **position in the list**, not alphabetically: `owner` = 1, `member` = 2. Keep this in mind for `ORDER BY role`.

### `household_settings`

One row per household (PK = FK). If the row is missing, the backend uses the defaults.

| Column | Type | Default | Notes |
|---|---|---|---|
| `household_id` | INT UNSIGNED, PK, FK → households, cascade | | |
| `min_match_percent` | TINYINT UNSIGNED | 50 | `CHECK (BETWEEN 1 AND 100)`; recipes below this are hidden |
| `scoring_strategy` | VARCHAR(40) | `'ratio'` | `ratio` or `ignore_staples`. This is a string rather than an ENUM so that adding a strategy needs no schema change; the backend checks the value |
| `include_public_recipes` | BOOLEAN | TRUE | whether the public catalogue is included in search |

### `ingredients`

| Column | Type | Notes |
|---|---|---|
| `id` | INT UNSIGNED, auto-increment, PK | |
| `name` | VARCHAR(100), **UNIQUE** | ignores case and accents (see above). The unique index is also what makes `WHERE name IN (...)` lookups fast |
| `is_staple` | BOOLEAN, default FALSE | pantry staples (Salt, Oil, Water, Black Pepper), left out of the score by the `ignore_staples` strategy |

### `recipes`

| Column | Type | Notes |
|---|---|---|
| `id` | INT UNSIGNED, auto-increment, PK | |
| `household_id` | INT UNSIGNED **NULL**, FK → households, cascade | `NULL` = public catalogue recipe |
| `name` | VARCHAR(150) | |
| `category` | VARCHAR(60) NULL | e.g. "Chicken", "Dessert" |
| `instructions` | TEXT NULL | (the backend limits household recipes to 5,000 characters; the catalogue to 10,000) |
| `image_url`, `source_url` | VARCHAR(500) NULL | catalogue only, `https://` only |

Indexes: `idx_recipes_household (household_id)` for "this household's recipes" and "public recipes" (`IS NULL`), and `idx_recipes_category (category)` for filtering the catalogue by category.

### `recipe_ingredients`

The many-to-many link between recipes and ingredients.

| Column | Type | Notes |
|---|---|---|
| `recipe_id` | INT UNSIGNED, FK → recipes, cascade | |
| `ingredient_id` | INT UNSIGNED, FK → ingredients, cascade | |
| `measure` | VARCHAR(200) NULL | e.g. `"200g caster sugar"` (catalogue only) |

- **PK `(recipe_id, ingredient_id)`**: an ingredient appears at most once per recipe, and "all ingredients of recipe X" is fast.
- **`idx_recipe_ingredients_ingredient (ingredient_id, recipe_id)`**: the reverse direction, "which recipes contain ingredient Y". This is **the index that makes recommendations fast**: the candidate query in `RecipeRepository.findCandidatesByIngredients` starts from the user's ingredients and looks up their recipes, so it reads only matching recipes instead of all 10,000.

---

## migrations/001_registration.sql

Adds the tables for self-service registration (stage 3). It uses `CREATE TABLE IF NOT EXISTS`, so it is **safe to run on every start**. That is how an older database that already has data gets the new tables without being reset.

### `household_invites`

| Column | Type | Notes |
|---|---|---|
| `code` | CHAR(12), PK | random code from a 32-character alphabet (no I/O/0/1); shown as `XXXX-XXXX-XXXX` |
| `household_id` | INT UNSIGNED, FK → households, cascade | the household the invite is for |
| `created_by` | INT UNSIGNED, FK → users, cascade | the owner who made it |
| `expires_at` | DATETIME | creation time + 7 days (UTC) |
| `used_by` | INT UNSIGNED NULL, FK → users, **SET NULL** | who joined with it; deleting that user keeps the invite record |
| `used_at` | DATETIME NULL | `NULL` = not used yet. An invite is **active** while `used_at IS NULL AND expires_at > now` |
| `created_at` | DATETIME, default now | used to sort the invite list |

Index `idx_invites_household` is for "this household's invites". When someone joins, the backend reads the invite with `SELECT … FOR UPDATE`, which locks the row so one code can't be used twice at the same moment.

### `rate_limit_hits`

Counters for brute-force protection (failed logins, sign-ups). They are kept in MySQL so that **every API container shares them**.

| Column | Type | Notes |
|---|---|---|
| `bucket` | VARCHAR(255), PK | `"<rule>:<key>:<windowStart>"`, e.g. `login-email:jonas@petraiciai.test:1765447200000` |
| `hits` | INT UNSIGNED | increased in a single atomic upsert |
| `expires_at` | DATETIME | the end of the time window |

Index `idx_rate_limit_expires` makes the occasional `DELETE … WHERE expires_at <= now` cleanup cheap.

---

## public-recipes.sql

**Generated: don't edit it by hand.** Rebuild it with [backend/scripts/catalog/build-public-catalog.js](../backend/scripts/catalog/build-public-catalog.js) (see [backend/scripts/README.md](../backend/scripts/README.md)). Source: TheMealDB. Ingredient name variants are merged first (e.g. "caster sugar" → "Sugar", "cilantro" → "Coriander").

Structure:

1. `SET NAMES utf8mb4;`
2. **One large `INSERT IGNORE INTO ingredients (name, is_staple)`** with ~680 unique ingredients, sorted. `IGNORE` skips names that already exist.
3. **`UPDATE ingredients SET is_staple = TRUE WHERE name IN ('Salt', 'Oil', 'Water', 'Black Pepper')`**: marks staples even if those rows already existed (which `INSERT IGNORE` would have skipped).
4. **790 blocks, one per recipe**, sorted by name:
   ```sql
   INSERT INTO recipes (household_id, name, category, instructions, image_url, source_url)
     VALUES (NULL, 'Acaraje …', 'Seafood', '…', 'https://…', 'https://…');
   SET @r = LAST_INSERT_ID();                       -- remember the new recipe id
   INSERT IGNORE INTO recipe_ingredients (recipe_id, ingredient_id, measure) VALUES
     (@r, (SELECT id FROM ingredients WHERE name = 'Black eyed peas'), '800g'),
     (@r, (SELECT id FROM ingredients WHERE name = 'Garlic'), '1 clove garlic; 2 cloves garlic'),
     …;
   ```
   - `household_id = NULL` makes every recipe public.
   - Ingredient ids are looked up **by name** with a subquery, so the file works no matter which ids MySQL assigns.
   - When the same ingredient appears twice in one recipe, its measures are joined with `"; "`.

> The recipe inserts are **not idempotent**: running this file twice on the same database creates every public recipe twice. In normal use that can't happen, because it runs only right after `schema.sql` has emptied the tables.

---

## seed-demo.sql

Demo data, loaded only when `DEMO_MODE=true`. It is used for presentations and matches the in-memory test data in `backend/test/support/inMemory.js`, so the demo shows the same results as the tests.

### What it creates

**Households** (fixed ids, so the demo and tests can refer to them):

| id | name |
|---|---|
| 1 | Petraitis family |
| 2 | Kazlauskas family |

**Users**, all with the password **`demo123`** (they share one bcrypt hash):

| Email | Name | Household | Role |
|---|---|---|---|
| `jonas@petraiciai.test` | Jonas Petraitis | 1 | owner |
| `ona@petraiciai.test` | Ona Petraitienė | 1 | member |
| `rasa@kazlauskai.test` | Rasa Kazlauskienė | 2 | owner |
| `tomas@kazlauskai.test` | Tomas Kazlauskas | 2 | member |

**Settings:** both households get 50 % and `ratio`. `include_public_recipes` uses the default, TRUE.

**Ingredients:** 23 names (`INSERT IGNORE`, so names the catalogue already added are reused). `Oil` and `Salt` are marked as staples.

**Recipes:**

- **12 shared recipes that each household gets its own copy of** (not public): Chicken Stew, Chicken Salad, Roast Chicken, Chicken Pilaf, Mac and Cheese, Stuffed Peppers, Thin Pancakes, Cheese Omelette, Mashed Potatoes, Beef Stew, Tomato Soup, Cabbage Stew. Because both households start with the same recipes, any difference in their search results after one changes its settings must come from the settings.
- **1 private recipe each**, used to show isolation: **Potato Dumplings** (Petraitis) and **Cold Beetroot Soup** (Kazlauskas).
- Every recipe gets a category and instructions.

### How the SQL works

Instead of writing out each recipe's id, it uses **temporary helper tables**:

1. **`seed_items (household_id, recipe_name, ingredient_name)`**: one row per recipe–ingredient pair. Here `household_id = NULL` means **"give this recipe to every household"**. It does *not* mean public; that meaning applies only in the real `recipes` table.
2. **Create the recipes:** `INSERT INTO recipes … SELECT DISTINCT h.id, s.recipe_name FROM seed_items s JOIN households h ON s.household_id IS NULL OR s.household_id = h.id`. A `NULL` row is joined to *every* household, so each household gets its own copy. A row with a number goes only to that household.
3. **Link ingredients:** joins `seed_items` → `recipes` by name, limited to household recipes (`r.household_id IS NOT NULL`) and to the right household, then to `ingredients` by name. The ids are found by name, so the file doesn't depend on which ids MySQL assigns.
4. `DROP TABLE seed_items`.
5. **`seed_details (recipe_name, category, instructions)`**: one row per recipe, applied with `UPDATE recipes JOIN seed_details ON name … WHERE household_id IS NOT NULL`. The `WHERE` ensures public catalogue recipes with the same name are never touched. Then `DROP TABLE seed_details`.

> `seed-demo.sql` inserts households with **fixed ids 1 and 2**. It assumes a fresh database (which is the only time `db-init.js` runs it).

---

## Typical tasks

| Task | How |
|---|---|
| Start from scratch (Docker) | `docker compose down -v` (deletes the `db-data` volume), then `docker compose up` |
| Start from scratch (local) | `npm run db:init` in `backend/` (without `--if-empty` it **always** runs `schema.sql`, deleting all data) |
| Change the schema | add `migrations/002_<name>.sql` using `IF NOT EXISTS` or another statement that is safe to run again. It will run on every start, after `001` |
| Refresh the public catalogue | rerun `build-public-catalog.js`, then reset the database |
| Add benchmark data | `npm run seed:large` (adds households `bench1000@test` etc., see `backend/scripts/README.md`) |

> **Several API containers starting at once:** each one runs `db-init.js --if-empty` on startup. On a **fresh** database, if several start at the same moment (e.g. `docker compose up --scale api=3`), they can all see "no tables yet" and all run `schema.sql`, `public-recipes.sql` and the demo seed together. The result can be duplicate public recipes, or errors from inserting the same household ids twice. With the default single `api` service this doesn't happen. Otherwise, start one API container first, or run `db:init` once as a separate step.
