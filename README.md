# Recipes Match – galutinė SaaS sistema (III etapas)

Receptų rekomendavimo sistema **keliems klientams**: kiekvienas namų ūkis turi savo privačius receptus (su gaminimo būdu), naudotojus su rolėmis ir savo rekomendavimo taisyklę. Programa taip pat pateikia **viešą katalogą** – 790 receptų su gaminimo būdu (šaltinis – [TheMealDB](https://www.themealdb.com)), naršomą ir be prisijungimo.
Technologijos: React (Vite) · Node.js/Express · MySQL 8 · Docker Compose.

📄 **Architektūros dokumentas:** [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md)
📊 **Kokybės atributų rezultatai:** [docs/rezultatai/](docs/rezultatai/)
☁️ **Veikia debesyje:** https://recepies-match.up.railway.app (diegimas ir pakartojimas: [docs/DIEGIMAS-DEBESYJE.md](docs/DIEGIMAS-DEBESYJE.md))

## Paleidimas (Docker)

Reikia: Docker Desktop (arba Docker Engine + Compose v2).

```bash
cd recipe-match
cp .env.example .env          # paruošimas: pakeiskite slaptažodžius ir JWT_SECRET
docker compose up --build     # paleidimas viena komanda
```

Atidarykite **http://localhost:8080**. Naujas paskyras galima susikurti prisijungimo lange („Create an account or join a household“).

**Demo režimas (`DEMO_MODE`).** `.env.example` turi `DEMO_MODE=true`: tuščioje DB sukuriami du demo namų ūkiai su paskyromis žemiau, o prisijungimo lange jie išvardijami. **Tikram diegimui nustatykite `DEMO_MODE=false`** – tada DB pradeda be naudotojų, demo paskyros nerodomos, o naudotojai registruojasi patys. (Jei DB jau sukurta su demo duomenimis, jie lieka – režimas tik nebesėja jų iš naujo ir neberodo prisijungimo lange.) Visų demo paskyrų slaptažodis: `demo123`.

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
npm test                      # 85 testai: II etapo modulio, izoliacijos, rolių, nustatymų, viešo katalogo, registracijos, kvietimų, užklausų ribojimo, be būsenos, Correctness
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
| `test/registration.test.js` | Registracija sukuria naują namų ūkį su naudotoju-šeimininku; dubliuotas el. paštas – 409; netinkama įvestis – 400 |
| `test/invites.test.js` | Prisijungimas kvietimo kodu (nariu), kodas vienkartinis, galioja 7 d., atšaukiamas; kito namų ūkio kvietimų valdyti negalima |
| `test/rate-limit.test.js` | Nesėkmingų prisijungimų ir registracijų ribojimas (429 + `Retry-After`), langas baigiasi, du API egzemplioriai dalijasi ribomis |
| `test/demo-mode.test.js` | `DEMO_MODE`, `TRUST_PROXY`, kurie SQL failai vykdomi tuščiai ir esamai DB |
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

`database/public-recipes.sql` sugeneruotas iš TheMealDB ir įkeliamas tuščioje DB (demo režime – ir `seed-demo.sql`). Atnaujinti (reikia interneto):

```bash
cd backend && node scripts/catalog/build-public-catalog.js   # → database/public-recipes.sql
npm run db:init                                              # arba: docker compose down -v && docker compose up --build
```

Ingredientų variantų suvienodinimas (pvz. *chicken breast / thighs* → *Chicken*): `backend/scripts/catalog/ingredientMap.js`.

## API

Visi kliento duomenų adresai: `/api/households/:householdId/...`. Reikia `Authorization: Bearer <JWT>`, o `:householdId` turi sutapti su žetonu.

| Metodas ir kelias | Rolė | Aprašas |
|---|---|---|
| `GET /api/config` | – | `{demoMode}` – ar rodyti demo paskyras |
| `POST /api/auth/login` | – | `{email, password}` → `{token, user}`. Ne daugiau kaip 10 nesėkmingų bandymų per 15 min. vienam el. paštui ir 30 vienam IP, kitaip 429 |
| `POST /api/auth/register` | – | `{email, password (≥ 8), displayName, householdName}` → naujas namų ūkis, naudotojas – owner, `{token, user}` |
| `POST /api/auth/join` | – | `{inviteCode, email, password, displayName}` → narys (member) kvietusiame namų ūkyje. Registracijos ir prisijungimai kodu: ne daugiau kaip 10 per valandą vienam IP |
| `GET /api/catalog?q=&category=&page=` | – (be prisijungimo) | Viešo katalogo paieška, po 24 |
| `GET /api/catalog/categories`, `GET /api/catalog/:id` | – | Kategorijos; recepto detalė su gaminimo būdu |
| `GET /api/me` | bet kuri | Prisijungęs naudotojas |
| `GET …/ingredients` | bet kuri | Namų ūkio (ir, jei įjungta, viešo katalogo) ingredientai |
| `POST …/recommendations` | bet kuri | `{ingredients:[…]}` → `{results, warning, settings}` |
| `GET …/recipes`, `GET …/recipes/:id` | bet kuri | Namų ūkio receptai |
| `POST …/recipes`, `DELETE …/recipes/:id` | owner | `{name, ingredients:[…], instructions?}`; trinti galima tik savo |
| `GET …/settings` | bet kuri | `{settings, strategies}` |
| `PUT …/settings` | owner | `{minMatchPercent: 1–100, scoringStrategy: "ratio" \| "ignore_staples", includePublicRecipes: bool}` |
| `GET …/members` | bet kuri | Namų ūkio nariai |
| `GET …/invites`, `POST …/invites`, `DELETE …/invites/:code` | owner | Aktyvūs kvietimo kodai; naujas kodas (vienkartinis, galioja 7 d.); atšaukimas |

## Struktūra

```
docker-compose.yml   .env.example   Dockerfile (debesiui)
database/            schema.sql, public-recipes.sql (sugeneruotas), seed-demo.sql (tik DEMO_MODE), migrations/ (vykdomos kiekvieno paleidimo metu)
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
