# Recipes Match – galutinė SaaS sistema (III etapas)

Receptų rekomendavimo sistema **keliems klientams**: kiekvienas namų ūkis turi savo privačius receptus (su gaminimo būdu), naudotojus su rolėmis ir savo rekomendavimo taisyklę. Programa taip pat pateikia **viešą katalogą** – 790 receptų su gaminimo būdu (šaltinis – [TheMealDB](https://www.themealdb.com)), naršomą ir be prisijungimo.
Technologijos: React (Vite) · Node.js/Express · MySQL 8 · Docker Compose.

📄 **Architektūros dokumentas:** [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md)
📊 **Kokybės atributų rezultatai:** [docs/rezultatai/](docs/rezultatai/)
☁️ **Veikia debesyje:** https://app-production-753a60b5.up.railway.app (diegimas ir pakartojimas: [docs/DIEGIMAS-DEBESYJE.md](docs/DIEGIMAS-DEBESYJE.md))

## Paleidimas (Docker)

Reikia: Docker Desktop (arba Docker Engine + Compose v2).

```bash
cd recipe-match
cp .env.example .env          # paruošimas: pakeiskite slaptažodžius ir JWT_SECRET
docker compose up --build     # paleidimas viena komanda
```

Atidarykite **http://localhost:8080**. Visų demo paskyrų slaptažodis: `demo123`.

| El. paštas | Namų ūkis | Rolė |
|---|---|---|
| jonas@petraiciai.test | Petraitis family | owner (šeimininkas) |
| ona@petraiciai.test | Petraitis family | member (šeimos narys) |
| rasa@kazlauskai.test | Kazlauskas family | owner |
| tomas@kazlauskai.test | Kazlauskas family | member |

Kiti veiksmai:

```bash
docker compose logs api       # konfigūracija, kurią API gavo iš aplinkos kintamųjų
docker compose up -d --scale api=2 && docker compose restart web   # du API egzemplioriai – žr. X-Served-By antraštę
docker compose down -v        # sustabdyti ir ištrinti DB (kitą kartą seed įvyks iš naujo)
```

## Testai

```bash
cd backend
npm install
npm test                      # 62 testai: II etapo modulio, izoliacijos, rolių, nustatymų, viešo katalogo, be būsenos, Correctness
```

| Failas | Ką tikrina |
|---|---|
| `test/recommender.test.js` | II etapo pagrindinio modulio scenarijai (I etapo dokumentas) |
| `test/scoring.test.js` | Vertinimo strategijos, ribos be slankiojo kablelio paklaidų, registras |
| `test/tenant-isolation.test.js` | Kito namų ūkio duomenų negalima skaityti ar keisti (403/404), net pakeitus id |
| `test/roles.test.js` | `member` – 403 keičiant, `owner` – leidžiama |
| `test/settings-effect.test.js` | Vieno namų ūkio nustatymas keičia tik jo rezultatus |
| `test/public-catalog.test.js` | Viešas katalogas: be prisijungimo, tik skaitymui, įtraukiamas/išjungiamas namų ūkio nustatymu |
| `test/stateless.test.js` | Du API egzemplioriai aptarnauja tą patį naudotoją be bendros atminties |
| `test/correctness/` | 17 rankiniu būdu apskaičiuotų atvejų |

## Kokybės atributų bandymai (pakartojami)

**Correctness** (pagrindinis):

```bash
cd backend
npm run test:correctness                                       # be DB → docs/rezultatai/correctness.md
node scripts/correctness-report.js --api http://localhost:8080 # prieš Docker + MySQL → correctness-mysql.md
```

**Time Behaviour** (papildomas) – 1 000 / 5 000 / 10 000 receptų, 5 ingredientai, tikslas ≤ 2 s:

```bash
docker compose exec api npm run seed:large                     # ~1–2 min.
cd backend && node scripts/benchmark.js --api http://127.0.0.1:8080   # → docs/rezultatai/time-behaviour.md
# 127.0.0.1, ne localhost: kai kuriuose Windows kompiuteriuose Node fetch į localhost (::1) prideda ~0,6 s
```

## Gynimo demonstracija

```bash
cd backend && node scripts/demo-saas.js --api http://localhost:8080
```

Parodo prisijungimą, 403 pakeitus namų ūkio id, 404 kito namų ūkio receptui, rolių skirtumą ir vieno kliento nustatymo poveikį abiem klientams. Pabaigoje atstato nustatymus.

## Paleidimas be Docker (kūrimui)

```bash
cd backend && cp .env.example .env   # įrašykite MySQL prisijungimą ir JWT_SECRET
npm install && npm run db:init && npm start          # http://localhost:3001
cd ../frontend && npm install && npm run dev         # http://localhost:5173
```

## Viešas katalogas

`database/public-recipes.sql` sugeneruotas iš TheMealDB ir įkeliamas kartu su `seed.sql`. Atnaujinti (reikia interneto):

```bash
cd backend && node scripts/catalog/build-public-catalog.js   # → database/public-recipes.sql
npm run db:init                                              # arba: docker compose down -v && docker compose up --build
```

Ingredientų variantų suvienodinimas (pvz. *chicken breast / thighs* → *Chicken*): `backend/scripts/catalog/ingredientMap.js`.

## API

Visi kliento duomenų adresai: `/api/households/:householdId/...`. Reikia `Authorization: Bearer <JWT>`, o `:householdId` turi sutapti su žetonu.

| Metodas ir kelias | Rolė | Aprašas |
|---|---|---|
| `POST /api/auth/login` | – | `{email, password}` → `{token, user}` |
| `GET /api/catalog?q=&category=&page=` | – (be prisijungimo) | Viešo katalogo paieška, po 24 |
| `GET /api/catalog/categories`, `GET /api/catalog/:id` | – | Kategorijos; recepto detalė su gaminimo būdu |
| `GET /api/me` | bet kuri | Prisijungęs naudotojas |
| `GET …/ingredients` | bet kuri | Namų ūkio (ir, jei įjungta, viešo katalogo) ingredientai |
| `POST …/recommendations` | bet kuri | `{ingredients:[…]}` → `{results, warning, settings}` |
| `GET …/recipes`, `GET …/recipes/:id` | bet kuri | Namų ūkio receptai |
| `POST …/recipes`, `DELETE …/recipes/:id` | owner | `{name, ingredients:[…], instructions?}`; trinti galima tik savo |
| `GET …/settings` | bet kuri | `{settings, strategies}` |
| `PUT …/settings` | owner | `{minMatchPercent: 1–100, scoringStrategy: "ratio" \| "ignore_staples", includePublicRecipes: bool}` |

## Struktūra

```
docker-compose.yml   .env.example   Dockerfile (debesiui)
database/            schema.sql, seed.sql, public-recipes.sql (sugeneruotas)
backend/src/
  config/            env.js (aplinkos kintamieji), Database.js
  auth/              TokenService (JWT), AuthService
  middleware/        authenticate, requireOwnHousehold, requireRole, errorHandler
  controllers/       HTTP sluoksnis
  services/          RecipeRecommender (pagrindinis modulis), RecipeService, SettingsService
  scoring/           vertinimo strategijos + registras
  models/            IngredientSet, Recipe, RecipeMatch, HouseholdSettings
  repositories/      vienintelė SQL vieta, filtruojama pagal household_id
  container.js       priklausomybių sujungimas
backend/scripts/     db-init, seed-large, benchmark, correctness-report, demo-saas, catalog/ (TheMealDB importas)
backend/test/        node:test + supertest
frontend/src/        React: pages/ (Login, Search, Recipes, Catalog, Settings), api/, components/
docs/                architektūros dokumentas, rezultatai, diegimas
```
