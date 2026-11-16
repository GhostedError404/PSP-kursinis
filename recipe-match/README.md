# Recipes Match – prototipas

Prototipas pagal kursinio darbo I dalies projektavimo dokumentą.
Technologijos: React (Vite) + Node.js/Express + MySQL.

## Struktūra

```
database/   schema.sql, seed.sql
backend/    Express API ir receptų rekomendavimo modulis
  src/models/        IngredientSet, Recipe, RecipeMatch
  src/services/      MatchCalculator (formulė), RecipeRecommender (taisyklės)
  src/repositories/  RecipeRepository (vienintelė SQL vieta)
  src/controllers/   RecipeController (HTTP)
  src/config/        Database (MySQL jungtys)
  test/              vienetiniai testai (node:test)
frontend/   React sąsaja
```

## Paleidimas

1. **Duomenų bazė** (MySQL 8):
   ```
   mysql -u root -p < database/schema.sql
   mysql -u root -p < database/seed.sql
   ```
2. **Serveris**:
   ```
   cd backend
   cp .env.example .env     # įrašykite savo MySQL slaptažodį
   npm install
   npm start                # http://localhost:3001
   ```
3. **Sąsaja** (kitame terminale):
   ```
   cd frontend
   npm install
   npm run dev              # http://localhost:5173
   ```

## Testai (be duomenų bazės)

```
cd backend
npm install
npm test
```

## Algoritmas

- balas = sutampantys recepto ingredientai / visi recepto ingredientai
- rodomi receptai, kurių balas >= 50 %
- rikiuojama pagal balą mažėjimo tvarka; lygius balus skiria trūkstamų ingredientų kiekis
- procentas rodomas apvalinant žemyn (2/3 = 66 %), kaip dokumento scenarijuje
- įspėjimas rodomas, jei bent vieno recepto balas < 60 % (konstanta `LOW_MATCH_SCORE`)

## API

- `GET  /api/ingredients` -> `{ ingredients: [...] }`
- `POST /api/recommendations` su `{ "ingredients": ["Vištiena", "Ryžiai"] }`
  -> `{ results: [...], warning: string|null }`; tuščias sąrašas -> 400
