# Diegimas debesyje (Railway)

**Veikianti sistema:** https://recepies-match.up.railway.app
(demo paskyros ir slaptažodis `demo123` – kaip README).

## Kas įdiegta

```mermaid
flowchart LR
  U([Naršyklė]) -- HTTPS --> APP
  subgraph railway["Railway projektas „recipes-match“ (aplinka production)"]
    APP["Paslauga <b>app</b><br/>vieno konteinerio atvaizdas iš ../Dockerfile<br/>Express API + sukompiliuota React sąsaja (STATIC_DIR)"]
    DB[("Paslauga <b>MySQL</b><br/>Railway MySQL 9 + tomas")]
    APP -- "privatus tinklas<br/>mysql.railway.internal:3306" --> DB
  end
```

| Dalis | Kaip sukonfigūruota |
|---|---|
| Atvaizdas | [`recipe-match/Dockerfile`](../Dockerfile): 1) sukompiliuoja React sąsają, 2) įdiegia API, 3) paleidžia `node scripts/db-init.js --if-empty && node src/server.js`. Pirmą kartą sukuria lenteles, demo duomenis ir 790 viešų receptų; vėliau DB nekeičia („DB already initialised – skipping“). |
| Konfigūracija | Tik aplinkos kintamieji. `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` yra **nuorodos** į MySQL paslaugos kintamuosius (`${{MySQL.MYSQLHOST}}` ir t. t.), todėl slaptažodis niekur nekopijuojamas. `JWT_SECRET` – atsitiktinė 64 simbolių eilutė, nustatyta per stdin (`--set-from-stdin`). `PORT=3001`, `JWT_EXPIRES_IN=8h`. |
| Demo režimas | `DEMO_MODE=true` – sėjami ir rodomi demo namų ūkiai (gynimui). Tikram diegimui – `DEMO_MODE=false`: DB pradeda be naudotojų, naudotojai registruojasi patys. `TRUST_PROXY` (numatyta 1) – Railway tarpinio serverio šuolis, kad užklausų ribojimas matytų tikrą kliento IP. |
| Kas neįkeliama | [`.railwayignore`](../.railwayignore): `.env`, `node_modules`, `dist`. |
| Viešas adresas | Railway paslaugos domenas `recepies-match.up.railway.app` (sugeneruotas ir pervadintas), nukreiptas į prievadą 3001. |

## Patikrinimas (2026-12-10)

| Bandymas | Rezultatas |
|---|---|
| `curl https://recepies-match.up.railway.app/api/health` | `{"status":"ok"}` |
| Sąsaja (`/`) ir viešas katalogas (`/api/catalog/categories`) | puslapis atsidaro, 790 viešų receptų |
| `node backend/scripts/demo-saas.js --api https://recepies-match.up.railway.app` | 403 kito namų ūkio duomenims, 404 svetimam receptui, 401 be žetono, 403 nariui keičiant nustatymus, vieno namų ūkio nustatymas keičia tik jo rezultatus |
| `node backend/scripts/correctness-report.js --api https://recepies-match.up.railway.app` | **17 / 17** ([ataskaita](rezultatai/correctness-cloud.md)) |

## Kaip įdiegta (pakartojama nuo nulio)

Reikia: Railway paskyros ir Node.js. Komandos vykdomos `recipe-match/` kataloge.

```bash
npx @railway/cli@5 login                         # vieną kartą, atsidaro naršyklė
npx @railway/cli@5 init -n recipes-match         # projektas, susiejamas su šiuo katalogu
npx @railway/cli@5 add -d mysql                  # MySQL paslauga
npx @railway/cli@5 add -s app \
  -v 'DB_HOST=${{MySQL.MYSQLHOST}}' -v 'DB_PORT=${{MySQL.MYSQLPORT}}' \
  -v 'DB_USER=${{MySQL.MYSQLUSER}}' -v 'DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}' \
  -v 'DB_NAME=${{MySQL.MYSQLDATABASE}}' -v 'PORT=3001' -v 'JWT_EXPIRES_IN=8h'
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" \
  | npx @railway/cli@5 variables -s app --set-from-stdin JWT_SECRET --skip-deploys
npx @railway/cli@5 up -s app --ci                # įkelia kodą, Railway sukompiliuoja Dockerfile ir paleidžia
npx @railway/cli@5 domain -s app -p 3001         # viešas adresas (sugeneruojamas atsitiktinis)
npx @railway/cli@5 domain update <sugeneruotas-domenas> -s app --domain recepies-match   # pervadinti į recepies-match.up.railway.app
```

## Pakartotinis diegimas (po kodo pakeitimų)

```bash
cd recipe-match
npx @railway/cli@5 up -s app --ci                # naujas atvaizdas iš to paties Dockerfile
npx @railway/cli@5 logs -s app                   # turi būti „DB already initialised – skipping“
node backend/scripts/correctness-report.js --api https://recepies-match.up.railway.app
```

Duomenys MySQL tome išlieka, `db-init --if-empty` jų nekeičia. Demo duomenims atstatyti: Railway MySQL konsolėje ištrinti lenteles (pvz. `DROP TABLE recipe_ingredients, recipes, ingredients, household_settings, users, households;`) ir dar kartą `railway up` (arba **Redeploy**).

## Pastabos

- Railway MySQL – **9** versija, lokaliai ir Docker Compose – 8.4. Dėl to nustatymų įrašymas naudoja `INSERT … AS new ON DUPLICATE KEY UPDATE` (veikia 8.0.19+ ir 9), o ne pasenusį `VALUES()`.
- Kaina: Railway suteikia bandomąjį kreditą, vėliau ~5 USD/mėn. Po atsiskaitymo projektą galima ištrinti Railway skydelyje (Settings → Delete project).
