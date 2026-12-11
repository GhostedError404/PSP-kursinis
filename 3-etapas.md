# Architektūros dokumentas

**Projektas**  „Recipes Match“ – SaaS sistema, kuri pagal namuose turimus produktus rekomenduoja receptus, surikiuotus pagal ingredientų atitikimą. Klientas (tenant) – **namų ūkis**: jis turi savo privačius receptus su gaminimo būdu, naudotojus su rolėmis (`owner` – šeimininkas, `member` – šeimos narys) ir savo rekomendavimo taisyklę. Programa taip pat pateikia viešą 790 receptų katalogą, matomą visiems.
Paleidimas – [README](../README.md); veikianti sistema debesyje – https://recepies-match.up.railway.app (demo paskyros README, slaptažodis `demo123`).

## Projektavimas galutinėje sistemoje

**Naudotojo veiksmas**  Ona („Petraitis family“, rolė `member`) paieškos skiltyje pažymi turimus produktus *Flour, Milk, Eggs* ir spaudžia **Find recipes**. Jos namų ūkio šeimininkas prieš tai nustatymuose pasirinko taisyklę „Ignore pantry staples (salt, oil)“ (`ignore_staples`), minimalų atitikimą 50 % ir išjungė viešą katalogą. Pagrindinis modulis (`RecipeRecommender`) pritaiko būtent šio namų ūkio taisyklę ir grąžina: **Thin Pancakes 100 %**, **Cheese Omelette 66 %**. Kito namų ūkio („Kazlauskas family“, taisyklė `ratio`) naudotojas su ta pačia įvestimi gauna *Thin Pancakes 60 %, Cheese Omelette 50 %*.

### Sistemos schema

```mermaid
flowchart LR
    N["Naudotojas (Ona)"] -- "pažymi Flour, Milk, Eggs" --> S["Sąsaja (React)<br/>SearchPage"]
    S -- "POST /api/households/1/recommendations<br/>Bearer JWT {hid:1, role:member}<br/>{ingredients:[Flour, Milk, Eggs]}" --> G["nginx (web)"]
    G --> MW["API tarpinės funkcijos<br/>authenticate → requireOwnHousehold"]
    MW -- "req.auth.householdId = 1" --> C["RecipeController"]
    C -- "recommend(1, ingredientai)" --> M["Pagrindinis modulis<br/>RecipeRecommender"]
    M -- "1. household_settings WHERE household_id = 1" --> D[("MySQL")]
    D -- "50 %, ignore_staples,<br/>be viešo katalogo" --> M
    M -- "2. kandidatai: receptai su ≥1 ingredientu,<br/>household_id = 1" --> D
    D -- "Thin Pancakes, Cheese Omelette,<br/>Mashed Potatoes (+ is_staple)" --> M
    M -- "3. taisyklė: strategy.score() →<br/>riba ≥ 50 % → rikiavimas" --> ST["ScoringStrategyRegistry<br/>IgnoreStaplesScoringStrategy"]
    M -- "Thin Pancakes 100 %, Cheese Omelette 66 %" --> C
    C -- "200 JSON {results, warning, settings}" --> S
```

Sprendimą lemianti taisyklė taikoma 3 žingsnyje: kiekvienam kandidatui kviečiama namų ūkio pasirinkta strategija. Ji nusprendžia, kurie ingredientai įskaičiuojami į balą. Tada taikoma namų ūkio riba. Rankinis patikrinimas:

| Receptas | Ingredientai | Įskaičiuojami (be Oil, Salt) | Turima | Balas | Rodomas? |
|---|---|---|---|---|---|
| Thin Pancakes | Flour, Milk, Eggs, Oil, Salt | 3 | 3 | 3/3 = **100 %** | taip |
| Cheese Omelette | Eggs, Milk, Cheese, Salt | 3 | 2 | 2/3 = **66 %** (apvalinama žemyn) | taip |
| Mashed Potatoes | Potatoes, Milk, Butter, Salt | 3 | 1 | 1/3 = 33 % | ne (< 50 %) |

| Komponentas schemoje | Atsakomybė šiame scenarijuje | Vieta galutiniame kode |
| --- | --- | --- |
| Sąsaja (React) | Surenka pažymėtus ingredientus, siunčia užklausą su JWT, parodo rezultatus ir taikytą taisyklę | [SearchPage.jsx](../frontend/src/pages/SearchPage.jsx), [RecipeApi.js](../frontend/src/api/RecipeApi.js) `recommend()` |
| nginx (`web` konteineris) | Tiekia sąsają, `/api/*` persiunčia į `api` (adresas iš `API_UPSTREAM`) | [nginx.conf.template](../frontend/nginx.conf.template) |
| `authenticate` | Patikrina JWT parašą ir galiojimą, iš žetono įrašo `req.auth = {userId, householdId, role}` | [authenticate.js:11](../backend/src/middleware/authenticate.js#L11), [TokenService.js:21](../backend/src/auth/TokenService.js#L21) `verify()` |
| `requireOwnHousehold` | Leidžia tęsti tik jei URL `:householdId` sutampa su žetono `householdId`, kitaip 403 | [requireOwnHousehold.js:5](../backend/src/middleware/requireOwnHousehold.js#L5) |
| `RecipeController` | Namų ūkį perduoda **tik** iš `req.auth`, ne iš URL ar kūno | [RecipeController.js:32](../backend/src/controllers/RecipeController.js#L32) `recommend` |
| Pagrindinis modulis `RecipeRecommender` | Patikrina įvestį, gauna namų ūkio nustatymus, parenka strategiją, apskaičiuoja balus, filtruoja pagal ribą, rikiuoja, suformuoja įspėjimą | [RecipeRecommender.js:18-33](../backend/src/services/RecipeRecommender.js#L18-L33) `recommend()` |
| Vertinimo strategijos | `ratio` – visi ingredientai; `ignore_staples` – be bazinių produktų | [RatioScoringStrategy.js:12](../backend/src/scoring/RatioScoringStrategy.js#L12), [IgnoreStaplesScoringStrategy.js:12](../backend/src/scoring/IgnoreStaplesScoringStrategy.js#L12), [ScoringStrategyRegistry.js:30](../backend/src/scoring/ScoringStrategyRegistry.js#L30) |
| `RecipeMatch` | Procentas, ribos tikrinimas ir rikiavimas sveikaisiais skaičiais | [RecipeMatch.js:44](../backend/src/models/RecipeMatch.js#L44) `meetsThreshold()`, [:48](../backend/src/models/RecipeMatch.js#L48) `compare()` |
| Repozitorijos | Vienintelė SQL vieta: nustatymai ir kandidatai, visada su `household_id` sąlyga | [SettingsRepository.js:10](../backend/src/repositories/SettingsRepository.js#L10), [RecipeRepository.js:30](../backend/src/repositories/RecipeRepository.js#L30) `findCandidatesByIngredients()` |
| MySQL | `households`, `users`, `household_settings`, `recipes` (`household_id` NULL = viešas), `ingredients` (`is_staple`), `recipe_ingredients` | [schema.sql](../database/schema.sql) |

**Pasirinkimas ir jo pagrindimas**  Svarbiausias sprendimas – **Strategy šablonas su registru** ir priklausomybių įterpimas per konstruktorių:

```js
// backend/src/services/RecipeRecommender.js:21-33
const settings = await this.#settings.findByHousehold(householdId);   // kliento taisyklė iš DB
const strategy = this.#strategies.get(settings.scoringStrategy);      // Strategy pagal kliento nustatymą
const candidates = await this.#recipes.findCandidatesByIngredients(
  householdId, available, settings.includePublicRecipes);
const matches = candidates
  .map((recipe) => strategy.score(recipe, available))                 // KAIP skaičiuoti – strategijos reikalas
  .filter((m) => m.meetsThreshold(settings.minMatchPercent))          // kliento riba
  .sort(RecipeMatch.compare);                                         // I etapo rikiavimo taisyklės
```

- *Problema.* II etape formulė buvo viena ir įkalta (`MatchCalculator`, konstanta 50 %). III etape kiekvienas klientas turi turėti savo taisyklę. Su `if (strategy === …)` pagrindiniame modulyje kiekviena nauja taisyklė keistų patį modulį ir galėtų sugadinti esamas.
- *Open/Closed.* Nauja taisyklė = nauja klasė su `id`, `label`, `score(recipe, available)` ir viena `register()` eilutė [ScoringStrategyRegistry.js:30](../backend/src/scoring/ScoringStrategyRegistry.js#L30). `RecipeRecommender`, kontroleriai ir esamos strategijos nekeičiami. Tai tikrina testas „registry: a new strategy can be added without changing existing ones“ ([scoring.test.js:54](../backend/test/scoring.test.js#L54)).
- *Dependency Inversion.* Modulis gauna repozitorijas ir registrą per konstruktorių. Jos sujungiamos vienoje vietoje – [container.js:21](../backend/src/container.js#L21). Todėl tas pats kodas veikia su MySQL, o testuose – su atmintyje veikiančiomis repozitorijomis ([test/support/inMemory.js](../backend/test/support/inMemory.js)).
- *Single Responsibility.* Strategija sprendžia tik „ką įskaičiuoti“, `RecipeMatch` – balą, ribą ir tvarką, repozitorija – SQL, tarpinės funkcijos – prieigą.

**Nedidelis pakeitimas ir testas**  Dabar receptas rodomas, jei atitikimas **didesnis arba lygus** ribai (`matched·100 ≥ riba·counted`, [RecipeMatch.js:44](../backend/src/models/RecipeMatch.js#L44)). Jei reikėtų rodyti tik **griežtai didesnius** už ribą, keisčiau tik šį palyginimą (`>=` → `>`). Testas: namų ūkio riba 60 %, strategija `ratio`, įvestis *Flour, Milk, Eggs*. Dabar grąžinama *Thin Pancakes 60 %* (atvejis K08), po pakeitimo turi būti grąžinamas tuščias sąrašas. Kiti pakeitimai, kuriuos galėčiau parodyti gynime, yra nauja strategija (pvz. pagrindinių ingredientų svoris 2) arba įspėjimo ribos (`LOW_MATCH_PERCENT = 60`) perkėlimas į namų ūkio nustatymus.

> **II etapo testai** – [backend/test/recommender.test.js](../backend/test/recommender.test.js), paleidžiami `cd backend && npm test`. III etape pakeista tik `makeRecommender` (rekomendatorius gauna nustatymų repozitoriją ir strategijų registrą), o testų pavadinimai ir demo duomenys išversti į anglų kalbą. Scenarijai ir laukiami procentai liko tie patys. Numatytieji nustatymai (50 %, `ratio`) sutampa su II etapo elgesiu, todėl šie testai įrodo, kad pagrindinė funkcija tebeveikia. III etapo sprendimą tiesiogiai tikrina [scoring.test.js](../backend/test/scoring.test.js) ir [settings-effect.test.js](../backend/test/settings-effect.test.js).

## Pagrindinis kokybės atributas

**Atributas ir įgyvendintas sprendimas**  **Correctness** (funkcinis teisingumas), kaip numatyta I etape. Sistemos paskirtis – teisingai surikiuotos rekomendacijos. Klaidingas procentas ar tvarka naudotoją nuvestų prie netinkamo recepto. Įgyvendinta:
- Viena aiški formulė kiekvienoje strategijoje: balas = sutampantys / įskaičiuoti ingredientai.
- Riba ir rikiavimas skaičiuojami **sveikaisiais skaičiais** (`matched·100 ≥ riba·counted`, kryžminė daugyba [RecipeMatch.js:44-52](../backend/src/models/RecipeMatch.js#L44-L52)). Todėl slankiojo kablelio paklaida negali pakeisti sprendimo ties riba, pvz. 2/3 prieš 66 % ir 67 %.
- Procentas apvalinamas žemyn (2/3 = 66 %), kaip I etape.
- Deterministinis rikiavimas: balas ↓ → trūkstamų ingredientų skaičius ↑ → pavadinimas.
- Įvesties normalizavimas (raidžių dydis, tarpai, dublikatai); tuščia įvestis atmetama (HTTP 400).

**Pakartojamas bandymas**  17 atvejų [backend/test/correctness/cases.json](../backend/test/correctness/cases.json). Katalogas – „Petraitis family“ 13 receptų iš [seed.sql](../database/seed.sql), baziniai produktai *Oil, Salt*, viešas katalogas išjungtas (`includePublicRecipes: false`), kad rezultatus būtų galima apskaičiuoti rankomis. Kiekvienam atvejui užrašyti nustatymai, įvestis, laukiami receptai, procentai, tvarka, įspėjimas ir rankinis skaičiavimas (`calc`). Bandymas siunčia užklausas per visą HTTP sluoksnį (prisijungimas → nustatymai → paieška) ir pabaigoje atstato nustatymus.

```bash
cd backend && npm install
npm run test:correctness                                          # procese → docs/rezultatai/correctness.md
node scripts/correctness-report.js --api http://127.0.0.1:8080    # prieš Docker + MySQL → correctness-mysql.md
npm test                                                          # tas pats rinkinys yra bendro testų paleidimo dalis
```

| Sėkmės kriterijus | Faktinis rezultatas | Išvada ir įrodymas |
| --- | --- | --- |
| (1) Receptui *Chicken, Rice, Onion, Carrots* su įvestimi *Chicken, Rice, Onion* apskaičiuojama **75 %**, receptas pateikiamas aukščiau už mažesnio balo receptus (K01). (2) **Visuose** atvejuose rezultatas sutampa su rankiniu skaičiavimu. | K01: *Chicken Stew* 75 %, 1 vieta. **17 / 17** atvejų sutapo (100 %): procese, Docker (MySQL 8.4) ir debesyje (MySQL 9). | **Tikslas pasiektas.** Ataskaitos: [correctness.md](rezultatai/correctness.md), [correctness-mysql.md](rezultatai/correctness-mysql.md), [correctness-cloud.md](rezultatai/correctness-cloud.md). Kūrimo metu vienas rankinis lūkestis buvo neteisingas (*Chicken Pilaf* ir *Chicken Salad*, abu 50 %). Testas parodė, kad pagal I etapo 3 taisyklę pirmiau turi būti receptas, kuriam trūksta mažiau ingredientų – pataisytas lūkestis, ne kodas. Išvertus duomenis į anglų kalbą visi 17 atvejų perskaičiuoti iš naujo rankomis (pasikeitė lygių balų tvarka pagal pavadinimą) ir sutapo. |

## SaaS veikimas ir paleidimas

**Prisijungimas ir klientų izoliacija**  `POST /api/auth/login` ([AuthService.js:15](../backend/src/auth/AuthService.js#L15)) patikrina bcrypt slaptažodžio maišą ir išduoda JWT ([TokenService.js:13](../backend/src/auth/TokenService.js#L13)) su `sub` (naudotojas), `hid` (namų ūkis) ir `role`. Paskyros kuriamos registruojantis: `POST /api/auth/register` sukuria naują namų ūkį, kurio šeimininku tampa naudotojas, o `POST /api/auth/join` vienkartiniu kvietimo kodu (sukuria šeimininkas, galioja 7 d.) prijungia narį prie esamo namų ūkio ([RegistrationService.js](../backend/src/services/RegistrationService.js)). Nesėkmingi prisijungimai ir registracijos ribojami (429); skaitikliai saugomi MySQL, todėl ribos bendros visiems API egzemplioriams ([RateLimiter.js](../backend/src/security/RateLimiter.js)). Demo paskyros sėjamos tik kai `DEMO_MODE=true`. Teisės tikrinamos dviem lygiais:
1. **URL:** visi kliento duomenys pasiekiami tik per `/api/households/:householdId/...`. [requireOwnHousehold.js:5](../backend/src/middleware/requireOwnHousehold.js#L5) lygina `:householdId` su žetono `hid`.
2. **Duomenys:** kontroleriai perduoda `req.auth.householdId`, o kiekviena SQL užklausa turi `household_id = ?` ([RecipeRepository.js:62](../backend/src/repositories/RecipeRepository.js#L62) `findById`, [:143](../backend/src/repositories/RecipeRepository.js#L143) `delete`). Viešo katalogo receptai (`household_id IS NULL`) tik skaitomi.

Rezultatai, kai „Petraitis family“ (A, #1) naudotojas Jonas bando pasiekti „Kazlauskas family“ (B, #2) duomenis:

| Užklausa | Rezultatas |
|---|---|
| `GET /api/households/2/recipes` (skaityti B) | **403** „You do not have access to this household's data.“ |
| `PUT /api/households/2/settings` (keisti B) | **403**, B nustatymai nepasikeitė |
| `GET /api/households/1/recipes/20` (B recepto *Cold Beetroot Soup* id savo adrese) | **404** „Recipe not found.“ |
| `DELETE /api/households/1/recipes/20` | **404**, B receptas liko (tikrinama teste) |
| `POST /api/households/1/recipes` su `householdId: 2` kūne | receptas sukuriamas A, B jo nemato |
| be žetono / su suklastotu žetonu | **401** |

Įrodymai: [tenant-isolation.test.js](../backend/test/tenant-isolation.test.js), [public-catalog.test.js](../backend/test/public-catalog.test.js) ir gyvai `node backend/scripts/demo-saas.js --api <adresas>` (2 žingsnis).

**Rolės**  Veiksmas – namų ūkio nustatymų keitimas (`PUT /api/households/1/settings`). Rolė tikrinama maršrute `requireRole('owner')` ([app.js:63](../backend/src/app.js#L63), [requireRole.js:5](../backend/src/middleware/requireRole.js#L5)). Ona (`member`) gauna **403** „Only the household owner can perform this action.“, Jonas (`owner`) – **200**, nustatymai išsaugomi. Taip pat apsaugoti receptų kūrimas ir trynimas. `member` gali ieškoti, peržiūrėti receptus ir nustatymus. Sąsajoje nariui nustatymai rodomi tik skaitymui. Testai: [roles.test.js](../backend/test/roles.test.js).

**Kliento konfigūracija**  „Petraitis family“ (A) šeimininkas pakeitė vertinimo strategiją iš `ratio` į `ignore_staples`. Ta pati paieška *Flour, Milk, Eggs*:

| | A (Petraitis) | B (Kazlauskas) |
|---|---|---|
| Prieš pakeitimą | Thin Pancakes 60 %, Cheese Omelette 50 % | Thin Pancakes 60 %, Cheese Omelette 50 % |
| Po A pakeitimo | **Thin Pancakes 100 %, Cheese Omelette 66 %** | Thin Pancakes 60 %, Cheese Omelette 50 % (nepasikeitė) |

Nustatymai saugomi `household_settings` eilutėje su A `household_id`. Rekomendatorius kiekvienai užklausai skaito tik užklausos namų ūkio eilutę ([RecipeRecommender.js:21](../backend/src/services/RecipeRecommender.js#L21)). Tai įrodo [settings-effect.test.js](../backend/test/settings-effect.test.js): testas tikrina, kad B rezultatai po A pakeitimo lygiai tokie patys. Atsakyme grąžinami ir pritaikyti nustatymai (`settings`), sąsaja juos parodo. Kiti kliento nustatymai: minimalus atitikimas (1–100 %) ir viešo katalogo įtraukimas.

**API užklausa**  `POST /api/households/1/recommendations` su `Authorization: Bearer <JWT>`:
1. Kas naudotojas, koks jo namų ūkis ir rolė – iš **pasirašyto JWT** ([authenticate.js:11](../backend/src/middleware/authenticate.js#L11)), ne iš serverio sesijos.
2. Namų ūkio taisyklė – iš **MySQL** (`household_settings`), kiekvieną kartą iš naujo.
3. Receptai – iš **MySQL** (tik kandidatai).
4. Proceso atmintyje laikomi tik nekintantys objektai (strategijų registras, DB jungčių telkinys).

Todėl užklausą gali aptarnauti bet kuris API procesas, turintis tą pačią DB ir `JWT_SECRET`. Patikrinta dviem būdais. (a) [stateless.test.js](../backend/test/stateless.test.js) sukuria du atskirus programos egzempliorius: žetonas iš A tinka B, o B mato A įrašytą nustatymą. (b) Docker su dviem API konteineriais (`docker compose up -d --scale api=2 && docker compose restart web`): prisijungus per konteinerį `9f2da0f78dd7`, paieškos kaitaliojosi tarp `9f2da0f78dd7` ir `e513677509c8` (antraštė `X-Served-By`), visos grąžino tą patį rezultatą.

**Vietinis paleidimas**  Paruošimas – [README „Paleidimas (Docker)“](../README.md): `cp .env.example .env` ir slaptažodžių pakeitimas. Paleidimas viena komanda:

```bash
docker compose up --build
```

Paleidžiami trys konteineriai ([docker-compose.yml](../docker-compose.yml)): `db` (MySQL 8.4, pirmą kartą įvykdo `schema.sql`, `seed.sql`, `public-recipes.sql`), `api` (Node.js, laukia, kol `db` sveikas) ir `web` (nginx, http://localhost:8080). Konfigūracija ateina tik iš `.env` per aplinkos kintamuosius:
- `docker-compose.yml` perduoda `DB_*`, `JWT_SECRET`, `JWT_EXPIRES_IN` į `api` ([docker-compose.yml:21](../docker-compose.yml#L21)) ir `API_UPSTREAM` į `web`. Trūkstant privalomo kintamojo, Compose nepasileidžia (`${JWT_SECRET:?…}`).
- API juos skaito [env.js:1](../backend/src/config/env.js#L1) `loadConfig()`. Kode nėra numatytųjų slaptažodžių; trūkstant `DB_USER`, `DB_NAME` ar `JWT_SECRET`, API nepasileidžia.
- Paleidimo metu API išspausdina gautą konfigūraciją be paslapčių ([server.js:8](../backend/src/server.js#L8)): `docker compose logs api` rodo `DB_HOST: 'db'`, `JWT_SECRET: '*** (64 chars)'`.

## Architektūros dokumentas ir AI

### Kas pasikeitė nuo I etapo ir kodėl

**Pradinis projektas**  [I etapo dokumentas (pataisytas)](../../1-etapas-pataisytas.pdf): 3 sk. – pagrindinis modulis, 4 sk. – kokybės atributai, 5 sk. – sistemos struktūra.

| I etapo planas | Galutinis sprendimas | Pakeitimo priežastis ir pasekmė |
| --- | --- | --- |
| Vienas bendras receptų katalogas, vienas naudotojų tipas | Namų ūkiai (klientai), rolės `owner`/`member`, JWT prisijungimas | III etapas reikalauja kelių klientų sistemos. Visos kliento lentelės ir užklausos gavo `household_id`, atsirado tarpinės funkcijos `authenticate`, `requireOwnHousehold`, `requireRole`. |
| Fiksuota 50 % riba ir viena formulė (`MatchCalculator`) | Riba, vertinimo strategija ir viešo katalogo įtraukimas – kliento nustatymai; Strategy šablonas | Kliento nustatymas turi keisti pagrindinio modulio elgesį. `MatchCalculator` tapo `RatioScoringStrategy`; II etapo scenarijai tebeveikia su numatytaisiais nustatymais. |
| Balas – slankiojo kablelio trupmena | Riba ir rikiavimas sveikaisiais skaičiais | Correctness: kai riba keičiama nuo 1 iki 100 %, trupmenų palyginimas gali suklysti ties riba. Atsirado atvejai K08–K11, tikrinantys ribas. Kokybės atributas ir jo tikslas nepasikeitė. |
| Prielaida „bus sukauptas pakankamas receptų kiekis“ | Viešas katalogas – 790 receptų su gaminimo būdu iš [TheMealDB](https://www.themealdb.com) ([build-public-catalog.js](../backend/scripts/catalog/build-public-catalog.js)) + privatūs namų ūkių receptai | 13 demo receptų nepakako realiai paieškai. `recipes.household_id` gali būti NULL, ingredientų variantai suvienodinami ([ingredientMap.js](../backend/scripts/catalog/ingredientMap.js), pvz. *chicken breast / thighs* → *Chicken*), sąsajoje atsirado ingredientų paieška ir katalogo skiltis (prieinama ir neprisijungus). |
| Receptų peržiūra ir filtravimas pagal laiką, kalorijas, kategoriją | Recepto detalė su kiekiais ir gaminimo būdu; savo receptams galima įrašyti gaminimo būdą; katalogas filtruojamas pagal pavadinimą ir kategoriją | Laiko ir kalorijų duomenų šaltinyje nėra, todėl šis filtras neįgyvendintas. |
| Sąsaja ir duomenys lietuvių kalba | Visa sistema – anglų kalba (sąsaja, API pranešimai, ingredientai, receptai) | Viešas katalogas angliškas, mišri kalba sąsajoje buvo nepatogi. Correctness atvejai perskaičiuoti su angliškais pavadinimais. |
| Paleidimas rankiniu būdu (MySQL CLI + du terminalai) | Docker Compose viena komanda, konfigūracija iš aplinkos kintamųjų; vieno konteinerio atvaizdas debesiui | III etapo reikalavimas. Iš kodo pašalintas numatytasis DB slaptažodis. |
| Time Behaviour: ≤ 2 s su 10 000 receptų | Tikslas nepakeistas, pasiektas (p95 276 ms Docker) | DB indeksai ir filtravimas serverio pusėje pasiteisino, kaip planuota I etape. |
| React + Node.js/Express + MySQL | **Nepakeista** | Pradinis technologijų pasirinkimas pasiteisino: sluoksniuota struktūra leido pridėti klientų izoliaciją nekeičiant algoritmo klasių (`IngredientSet`, `RecipeMatch`). |

### AI panaudojimas

AI naudotas kuriant III etapą (programavimas, testai, dokumentacija). Pačioje sistemoje AI nenaudojamas.

| Įrankis ir užduotis | Kas sugeneruota ir panaudota | Ką atmetėte ar perrašėte ir kodėl | Kaip patikrinote |
| --- | --- | --- | --- |
| „Copilot“ – I etapo dokumento gramatika ir pagrindinio modulio aprašas | Teksto pataisymai, modulio aprašo juodraštis | Scenarijai perrašyti – AI pridėdavo neprašytų dalykų | Tekstas perskaitytas ir palygintas su užduotimi |
| **Claude Code** (Anthropic, Claude Opus 5.5) – III etapo reikalavimų analizė ir įgyvendinimas | Didžioji dalis III etapo kodo: kelių klientų architektūra (JWT, `requireOwnHousehold`, rolės), Strategy sprendimas, viešo katalogo importas iš TheMealDB, Docker ir Railway konfigūracija, testai (62), bandymų skriptai, šio dokumento juodraštis | Sprendimai priimti mano: klientu pasirinktas **namų ūkis** (AI siūlė restoraną/valgyklą); atsisakyta talpinti atvaizdą viešame Docker Hub; liepta visą sistemą (ir duomenis) versti į anglų kalbą. AI klaidos, rastos testais ir bandymais: neteisingai apskaičiuotas testo lūkestis (žr. Correctness), sintaksės klaida verčiant pranešimą („household's“ apostrofas), pasenusi `VALUES()` sintaksė, kuri galėjo neveikti debesies MySQL 9 – pakeista į `AS new`. Atmesti AI veiksmai: bandymas spėti vietinės MySQL slaptažodį ir trinti Docker tomus (sustabdyta leidimų sistemos). | Kodas peržiūrėtas; `npm test` (62 testai), Correctness 17/17 procese, Docker ir debesyje; `demo-saas.js` prieš veikiančią sistemą; Time Behaviour matavimai; dviejų API konteinerių bandymas |

**AI kaip sistemos funkcija**  Netaikoma – AI nėra sistemos dalis (kaip ir numatyta I etape).

## Papildomų balų įrodymai

**Diegimas debesyje** – Sistema veikia Railway: https://recepies-match.up.railway.app. Įdiegtas vieno konteinerio atvaizdas ([Dockerfile](../Dockerfile): API + React sąsaja) ir Railway MySQL 9 paslauga. DB prisijungimo kintamieji – nuorodos į MySQL paslaugos kintamuosius, `JWT_SECRET` – atsitiktinis. Pirmo paleidimo metu sistema pati sukūrė lenteles, demo duomenis ir 790 viešų receptų. Debesyje parodytas visas pagrindinis scenarijus:
- prisijungimas;
- paieška su rezultatais ir gaminimo būdu;
- prieigos patikros (403/404/401) ir rolės;
- vieno kliento nustatymo poveikis (`node backend/scripts/demo-saas.js --api https://recepies-match.up.railway.app`);
- Correctness **17 / 17** ([correctness-cloud.md](rezultatai/correctness-cloud.md)).

Pakartotinis diegimas: `npx @railway/cli@5 up -s app --ci`. Žurnale turi būti „DB already initialised – skipping“ – duomenys išlieka. Visi žingsniai nuo nulio – [DIEGIMAS-DEBESYJE.md](DIEGIMAS-DEBESYJE.md).

**Antras kokybės atributas** – **Time Behaviour** (I etapo antrasis atributas).

| | |
|---|---|
| **Sprendimas** | Filtravimas DB pusėje: SQL grąžina tik to namų ūkio (ir, jei įjungta, viešo katalogo) receptus, turinčius **bent vieną** pasirinktą ingredientą ([RecipeRepository.js:30](../backend/src/repositories/RecipeRepository.js#L30)). Naudojami indeksai `idx_recipes_household` ir `idx_recipe_ingredients_ingredient (ingredient_id, recipe_id)`. Gaminimo būdas (TEXT) paieškoje nekraunamas, balai skaičiuojami tik kandidatams. |
| **Bandymas** | Namų ūkiai su 1 000, 5 000 ir 10 000 sugeneruotų receptų (4–8 ingredientai, deterministinis generatorius). Įvestis – 5 dažniausi ingredientai, t. y. blogiausias atvejis su daugiausia kandidatų. Kiekvienam dydžiui 3 apšilimo + 30 matuojamų užklausų per HTTP. `docker compose up --build` → `docker compose exec api npm run seed:large` → `cd backend && node scripts/benchmark.js --api http://127.0.0.1:8080` (naudojamas `127.0.0.1`, ne `localhost`: šiame Windows kompiuteryje Node `fetch` į `localhost` (IPv6) kiekvienai užklausai pridėdavo ~0,65 s – tai kliento, ne sistemos savybė). |

| Sėkmės kriterijus | Faktinis rezultatas | Išvada ir įrodymas |
| --- | --- | --- |
| Su 10 000 receptų ir 5 ingredientais atsakymas **≤ 2 s** (p95 ir visi matavimai), be klaidų | Docker (nginx → API → MySQL): 1 000 – p95 69 ms; 5 000 – p95 146 ms; **10 000 – p50 185 ms, p95 276 ms, max 302 ms, 30/30 ≤ 2 s**. Lokaliai be Docker p95 svyravo 345–636 ms. | **Tikslas pasiektas** su ne mažesne kaip ~3 kartų atsarga. Ataskaita: [time-behaviour.md](rezultatai/time-behaviour.md). Laikas auga beveik tiesiškai su kandidatų skaičiumi. Jei katalogas augtų ~4 kartus, sutapimus reikėtų skaičiuoti SQL pusėje (`COUNT … GROUP BY`). |

Šis bandymas atskiras nuo Correctness: Correctness tikrina rezultatų teisingumą mažame rankomis apskaičiuotame kataloge, Time Behaviour – atsako laiką dideliame sugeneruotame kataloge.
