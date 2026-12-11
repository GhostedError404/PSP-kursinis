# `frontend/`: what each file and function does

The Recipe Match web app: a **React 18** single-page app built with **Vite**, served by **nginx** in Docker. It has no router library and no state-management library. Navigation is a `tab` state in `App.jsx`, and each page loads its own data through one API client class.

```bash
npm install
npm run dev      # Vite dev server on http://localhost:5173, /api proxied to http://localhost:3001
npm run build    # production build into dist/
```

## Structure

```
frontend/
├── index.html              HTML shell, loads src/main.jsx
├── vite.config.js          Vite + React plugin, dev proxy for /api
├── package.json            dependencies and scripts
├── Dockerfile              build with Node, then serve with nginx
├── nginx.conf.template     static files + /api reverse proxy
├── .dockerignore
└── src/
    ├── main.jsx            mounts <App /> into #root
    ├── App.jsx             session, login/register/catalogue screens, tabs
    ├── session.js          keeps the login in localStorage
    ├── styles.css          all styles
    ├── api/RecipeApi.js    the only place that talks to the backend
    ├── components/         reusable UI: IngredientPicker, ResultList, RecipeDetail
    └── pages/              one component per screen/tab
```

## How data flows

```
App (session state) ──creates──> RecipeApi({ session, onUnauthorized })
  │                                  │  fetch('/api/...')  +  Authorization: Bearer <JWT>
  └──passes api to──> pages ──call──>┘
                         │
               any 401 ──> onUnauthorized() ──> App.logout("Your session has expired…")
```

- The **household id is never typed in by the user.** `RecipeApi` takes it from the logged-in session (`session.user.household.id`). The backend then checks that it matches the JWT anyway.
- **Hiding owner-only controls is only a convenience.** The frontend hides owner actions from members (`isOwner`), but the real check is on the server (403). The Settings page says so to members.

---

## Configuration and build files

### index.html

The HTML shell: `<div id="root">` plus `<script type="module" src="/src/main.jsx">`. Vite replaces the script with the bundled files when building.

### vite.config.js

- `plugins: [react()]` turns on JSX and fast refresh in development.
- `server.proxy: { '/api': 'http://localhost:3001' }`: in `npm run dev`, requests to `/api/...` are forwarded to the backend. The app can always use the relative path `/api` in both development and production, so no CORS setup is needed.

### package.json

- Runtime dependencies are only `react` and `react-dom`. Build tools: `vite`, `@vitejs/plugin-react`.
- `"type": "module"` makes the project's `.js` files ES modules.
- `allowScripts` allows only `esbuild`'s install script to run (Vite needs its native binary). This is a safety setting that limits which packages may run code during `npm install`.

### Dockerfile

A **two-stage** build:

1. `node:20-alpine`: `npm ci` (exact versions from the lock file), then `npm run build` into `/app/dist`.
2. `nginx:1.27-alpine`: copies only `dist/` and the nginx template. The final image contains **no Node.js and no source code**.

`ENV API_UPSTREAM=http://api:3001` is the default backend address (the `api` service in `docker-compose.yml`).

### nginx.conf.template

The nginx image fills in `${API_UPSTREAM}` from the environment when the container starts (files in `/etc/nginx/templates/` are processed automatically).

- `location /api/`: forwards to the backend, passing the original `Host` and adding the client IP to `X-Forwarded-For`. The backend's `TRUST_PROXY=1` setting trusts exactly this one proxy, so rate limiting sees the real client IP.
- `location /`: serves the file if it exists, otherwise `index.html`, so refreshing the page always loads the app.

### .dockerignore

Leaves `node_modules` and `dist` out of the Docker build context, so the image does a clean install and build.

---

## src/main.jsx

The entry point: `createRoot(document.getElementById('root')).render(<App />)`, and imports `styles.css` once for the whole app.

## src/session.js

Keeps the login session (`{ token, user }`, as returned by login, register or join) in `localStorage` under the key `recipes-match-session`, so a page refresh doesn't log the user out.

- **`loadSession()`**: reads and parses it. Returns `null` if it's missing **or corrupted** (`try/catch` around `JSON.parse`), so a broken value can never crash the app.
- **`saveSession(session)`**: stores it as JSON.
- **`clearSession()`**: removes it (logout).

> The session is a copy taken at login. If the user's role or household name changes on the server, the UI shows the old value until they log in again. The server always uses the current value from the JWT and database.

---

## src/api/RecipeApi.js

The **only** module that calls `fetch`. Pages never build URLs themselves.

### `class ApiError extends Error`

An error carrying the HTTP `status`. `0` means the server couldn't be reached. Pages display `err.message`, which is the backend's `{ error }` text, written to be shown to users.

### `class RecipeApi`

Created by `App` with `{ session, onUnauthorized, baseUrl = '/api' }`.

**Static methods**, for calls that need no login (used on the login, register and catalogue screens):

| Method | Request | Returns |
|---|---|---|
| `getConfig()` | `GET /config` | `{ demoMode }` |
| `register(details)` | `POST /auth/register` | `{ token, user }` |
| `join(details)` | `POST /auth/join` | `{ token, user }` |
| `login(email, password)` | `POST /auth/login` | `{ token, user }` |
| `searchCatalog({ q, category, page })` | `GET /catalog?q=&category=&page=` (encoded with `URLSearchParams`) | `{ total, page, pageSize, recipes }` |
| `catalogCategories()` | `GET /catalog/categories` | `[{ name, count }]` |
| `getCatalogRecipe(id)` | `GET /catalog/:id` | full recipe |

**Instance methods**, for calls that need a login. All go to `/households/<my household id>/...` with the token:

| Method | Request | Returns |
|---|---|---|
| `getIngredients()` | `GET …/ingredients` | `string[]` |
| `recommend(ingredients)` | `POST …/recommendations` | `{ results, warning, settings }` |
| `getRecipes()` | `GET …/recipes` | recipe list (full details) |
| `getRecipeDetail(id, isPublic)` | public → `getCatalogRecipe(id)`; own → `GET …/recipes/:id` | full recipe |
| `createRecipe(name, ingredients, instructions)` | `POST …/recipes` | created recipe |
| `deleteRecipe(id)` | `DELETE …/recipes/:id` | nothing (204) |
| `getMembers()` | `GET …/members` | `[{ id, displayName, email, role }]` |
| `getInvites()` | `GET …/invites` | `[{ code, expiresAt, createdAt }]` |
| `createInvite()` | `POST …/invites` | `{ code, expiresAt }` |
| `revokeInvite(code)` | `DELETE …/invites/:code` (encoded with `encodeURIComponent`) | nothing |
| `getSettings()` | `GET …/settings` | `{ settings, strategies }` |
| `updateSettings(settings)` | `PUT …/settings` | saved settings |

**Private helpers:**

- **`get #household()`**: builds `"/households/<id>"` from the session.
- **`#request(path, options)`**: adds `Authorization: Bearer <token>` and calls `#send`. If the error is a **401** (token expired or invalid), it calls `onUnauthorized()` (App then logs the user out with a message) and still re-throws, so the page also stops what it was doing.
- **`static #send(url, options)`**: the single `fetch` wrapper.
  - always sends `Content-Type: application/json`;
  - a network failure throws `ApiError('Could not reach the server.', 0)`;
  - `204 No Content` returns `null`;
  - parses the JSON (an invalid body counts as `{}`);
  - an error status throws `ApiError(data.error ?? 'An unexpected error occurred.', status)`;
  - otherwise returns the parsed data.

---

## src/App.jsx

The root component. It owns the session and decides what to show.

### Constants

- `TABS`: the five sections: Search, Our recipes, Catalogue, Household, Settings.
- `ROLE_LABEL`: the text shown for each role (`owner`, `member`). It currently maps each role to itself, so this is the place to translate the labels.

### `App()`

**State:**

| State | Meaning |
|---|---|
| `session` | `{ token, user }` or `null`. Starts from `loadSession` (passed as a function, so it runs only once) |
| `tab` | the open tab, default `'search'` |
| `notice` | message shown on the login screen (e.g. session expired) |
| `browsingCatalog` | a logged-out user is browsing the public catalogue |
| `registering` | the register/join screen is open |
| `demoMode` | whether to show the demo accounts (from `GET /api/config`, treated as off if the request fails) |

**Functions:**

- **`logout(message = null)`** (`useCallback`): clears the stored session, sets `session` to `null`, shows `message` on the login screen, and switches back to the Search tab.
- **`api`** (`useMemo`): a new `RecipeApi` **whenever the session changes**, or `null` when logged out. Its `onUnauthorized` callback logs out with "Your session has expired – please log in again."
- **`onLogin(newSession)`**: used by the login and register pages. Saves the session, clears the notice, and leaves the register screen.

**What gets shown** (checked in this order):

1. Not logged in and browsing → a header with "Log in" plus `<CatalogPage />`.
2. Not logged in and registering → `<RegisterPage />`.
3. Not logged in → `<LoginPage />`.
4. Logged in → a header (household name, display name, role badge, "Log out"), the tab bar, and the active page.

Each household page gets `key={user.id}`, so logging in as someone else **remounts** the page and clears any data left over from the previous user. Tab buttons use `aria-current="page"` for screen readers.

---

## src/components/

### IngredientPicker.jsx — `IngredientPicker({ ingredients, selected, onToggle })`

The ingredient selector on the Search page.

- **Props:** `ingredients` (all names offered), `selected` (chosen names), `onToggle(name)` (adds or removes one).
- **State:** `filter`, the search box text.
- **`visible`** (`useMemo`): ingredients **not yet selected** whose name contains the filter text, ignoring case.
- Shows selected ingredients as highlighted chips with **×** (click to remove), a search box ("Search N ingredients…"), and up to **`MAX_SHOWN` = 60** available chips (click to add). If more match, it shows "Showing 60 of N – refine your search". This keeps the page fast with ~700 ingredients.
- Accessibility: the chips are real `<button>`s with `aria-pressed`, and the lists have `aria-label`s.

### ResultList.jsx

Shows recommendation results.

#### `IngredientStrip({ matched, missing })` (internal)

A small bar with one segment per counted ingredient: green for ingredients you have, grey for missing ones. It is decoration only (`aria-hidden`), because the same information is written out below it.

#### `RecipeCard({ result, loadDetail })` (internal)

One result:

- thumbnail (`imageUrl + '/small'`, TheMealDB's small image size, loaded lazily), name, badges (**Public catalogue** / **Our recipe**, category), and the **percent**;
- the strip and the text "You have X of Y ingredients · missing: … · not counted: …" (the not-counted staples appear under the `ignore_staples` strategy);
- a "How to make it?" button that opens and closes `<RecipeDetail>`. The `load` function is memoised (`useCallback`) so the details aren't re-fetched on every render.

#### `ResultList({ results, minPercent, loadDetail })` (default export)

- With no results: an explanation that mentions the household's threshold ("…at least N % of the ingredients").
- Otherwise: "Recipes found: N", an ordered list of `RecipeCard`s, and **client-side paging**. It shows `PAGE` = 15 at first, and "Show more (remaining)" adds 15 more. The ranking order comes from the server.

### RecipeDetail.jsx — `RecipeDetail({ load })`

The details panel used everywhere (search results, catalogue, own recipes).

- **Props:** `load`, a function returning a promise of the full recipe. The parent decides where the recipe comes from (household API, catalogue API, or data it already has).
- Calls `load()` in a `useEffect` and shows "Loading…", an error, or the recipe: ingredients with measures (`ingredientDetails`), instructions ("No instructions provided." if empty, line breaks kept by CSS), and for public recipes a **source link** showing only the website's name, opened with `rel="noreferrer noopener"`, plus credit to TheMealDB.

> `useEffect` depends on `load`, so the parent should pass a stable function (`useCallback`). `RecipesPage` passes a new inline function (`() => Promise.resolve(r)`) on every render. Because it gives back the same object, React skips the extra re-render and it works. It could be tidied with `useCallback`, or by passing the recipe directly.

---

## src/pages/

Each page receives `api` (when logged in) and, if relevant, `isOwner`. Each page keeps its own `error` state, shown as a `notice-error` with `role="alert"`, and a `busy` state that disables buttons while a request is running.

### LoginPage.jsx — `LoginPage({ onLogin, notice, onBrowseCatalog, onRegister, demoMode })`

- An email + password form. **`submit`** calls `RecipeApi.login` and passes the session to `onLogin`. On failure it shows the server's message ("Incorrect email or password.", or the rate-limit message for 429).
- Shows `notice` from App (e.g. session expired) in the same spot as errors.
- Links to **register or join** and to **browse the catalogue** without logging in.
- **Demo accounts** (only when `demoMode` is on): the four `DEMO_USERS`. Clicking one fills in its email and the password `demo123`.

### RegisterPage.jsx — `RegisterPage({ onLogin, onCancel })`

One form, two modes (radio buttons):

- **`create`**: "Start a new household (you become its owner)". Asks for the household name.
- **`join`**: "Join a household with an invite code". Asks for the code (`XXXX-XXXX-XXXX`; the server accepts any letter case and separators).
- Both ask for display name, email and password (at least 8 characters; `minLength` checks it in the browser, and the server checks the real rules).
- **`set(field)`**: builds an `onChange` handler that updates one form field.
- **`submit`**: calls `RecipeApi.register` or `RecipeApi.join` with **only the fields that mode needs**, then `onLogin(session)`, so the user is logged in right away.
- "Already have an account? Log in" calls `onCancel`.

### SearchPage.jsx — `SearchPage({ api })`

**The main feature.**

- On load: `api.getIngredients()` fills the picker (the household's ingredients, plus the catalogue's if turned on).
- **`toggle(name)`**: adds or removes an ingredient from `selected`, and clears any error.
- **`search()`**: with nothing selected, it shows "Select at least one ingredient." **without calling the server**. Otherwise it calls `api.recommend(selected)` and stores `{ results, warning, settings }`.
- **`loadDetail(id, isPublic)`** (`useCallback`): passed down to the result cards. It chooses the catalogue or household endpoint.
- The results section shows the **household rule that was applied** (threshold, strategy from `STRATEGY_LABEL`, public catalogue included or not), the low-match **warning** if any (`role="status"`), and `<ResultList>`. `ResultList` has `key={JSON.stringify(selected)}`, so its "show more" paging resets whenever the selection changes.
- "Clear" removes the selection and the results.

### RecipesPage.jsx — `RecipesPage({ api, isOwner })`

The household's own (private) recipes.

- **`reload()`**: `api.getRecipes()` → `recipes`. Runs on load and after each change.
- **Owner only:** a "New recipe" form (name ≤ 150 characters, comma-separated ingredients, optional instructions ≤ 5000 characters). **`create`** sends `ingredients.split(',')`; the **server** trims each name, removes duplicates and drops blanks. On success it clears the form and reloads.
- **`remove(recipe)`**: asks for confirmation (`window.confirm`), deletes, then reloads. The **Delete** button is shown only to owners.
- The list shows each recipe's category badge and ingredient tags (staples styled with `tag-staple`), and an "Instructions" toggle that opens `RecipeDetail` with the recipe data already loaded. No extra request is needed, because the list already contains full details.

### CatalogPage.jsx — `CatalogPage()`

Browsing the public catalogue. It works both logged in (a tab) and logged out, because it only uses the static API methods.

- On load: `catalogCategories()` fills the category dropdown ("Chicken (52)"…).
- **Search with a short delay:** a `useEffect` on `[q, category, page]` waits **250 ms** before calling `searchCatalog`, and cancels the timer if the input changes again (`clearTimeout` in the cleanup). Typing "chicken" therefore sends one request instead of seven.
- Changing the search text or category returns to page 1.
- Each item shows its thumbnail, category and ingredient list. "How to make it?" opens **one recipe at a time** (`openId`). `loadDetail` is memoised on `openId`.
- **Pager:** "← Previous / page N of M / Next →". The number of pages is `ceil(total / pageSize)` (24 per page, set by the server).

### HouseholdPage.jsx — `HouseholdPage({ api, isOwner, currentUserId })`

Members and invites.

- **`formatDate(value)`** (module helper): formats a date in the browser's locale, e.g. "Dec 18, 2026".
- **`reload()`**: loads the members, and for owners also the active invites.
- **Members:** name, "(you)" next to the current user, email, and role badge.
- **Invites** (owner only; members see a short note instead):
  - **`createInvite()`**: `api.createInvite()`, then reload. The button shows "Creating…" while waiting.
  - **`revoke(code)`**: asks for confirmation, `api.revokeInvite(code)`, then reload.
  - **`copy(code)`**: copies the code to the clipboard and changes the button to "Copied".
  - Each invite shows the code (`XXXX-XXXX-XXXX`) and its expiry date.

> `navigator.clipboard` works only on **HTTPS or `localhost`**. On plain `http://` from another machine (e.g. `http://192.168.x.x:8080`) copying fails silently and the button keeps saying "Copy". The code is still shown, so it can be copied by hand.

### SettingsPage.jsx — `SettingsPage({ api, isOwner })`

The household's matching settings.

- On load: `api.getSettings()` gives `form` (current settings) and `strategies` (`[{ id, label }]` from the server, so a new backend strategy appears here **without frontend changes**).
- The form has: minimum match % (number 1–100), the scoring strategy (radio buttons), and "Include public catalogue recipes in search" (checkbox).
- **Members** see the same form **disabled**, with a note that only the owner can change it and that the server would refuse (403).
- **`save()`**: sends the form with `minMatchPercent` converted to a number (input fields always give strings), puts the server's answer back into the form, and shows "Settings saved. They apply only to your household." Errors (e.g. 400 for 0 or 101) are shown under the form.

---

## src/styles.css

One plain CSS file (no CSS modules or framework).

- **Colour variables** in `:root`: `--bg`, `--surface`, `--ink`, `--muted`, `--line`, `--green`/`--green-dark` (main colour), `--lemon` (highlight), and warning/error background and text colours.
- **Layout:** `.page` (main column), `.page-narrow` (login and register), `.topbar`, `.tabs`/`.tab`/`.tab-on`, `.card`, `.form`, `.actions`, `.filters`, `.pager`.
- **Components:** `.chip`/`.chip-on` (ingredient picker), `.recipe`, `.recipe-row`, `.thumb`, `.percent`, `.strip`/`.seg`/`.seg-have` (match bar), `.badge`/`.badge-public`/`.badge-own`, `.tag`/`.tag-staple`, `.role-owner`/`.role-member`, `.detail`, `.instructions`, `.invite-code`.
- **Messages:** `.notice` + `.notice-error` / `.notice-warn` / `.notice-ok`, `.empty`, `.muted`, `.small`.
- **Buttons:** `.primary`, `.secondary`, `.link`, `.link.danger`, and visible `:focus-visible` outlines for keyboard users.
- **Small screens:** `@media (max-width: 480px)` and `(max-width: 560px)` adjust the layout for phones.
