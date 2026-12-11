import 'dotenv/config';
import { loadConfig } from '../src/config/env.js';
import { Database } from '../src/config/Database.js';

const SIZES = (process.env.BENCH_SIZES ?? '1000,5000,10000').split(',').map(Number);
const INGREDIENT_COUNT = 300;
const DEMO_HASH = '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const db = new Database(loadConfig().db);
try {
  const names = Array.from({ length: INGREDIENT_COUNT }, (_, i) => [`Bench ingredient ${String(i + 1).padStart(3, '0')}`]);
  await db.query('INSERT IGNORE INTO ingredients (name) VALUES ?', [names]);
  const ingredientRows = await db.query("SELECT id FROM ingredients WHERE name LIKE 'Bench ingredient %' ORDER BY name");
  const ingredientIds = ingredientRows.map((r) => r.id);

  for (const size of SIZES) {
    const email = `bench${size}@test`;
    const existing = await db.query('SELECT household_id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      await db.query('DELETE FROM households WHERE id = ?', [existing[0].household_id]);
    }
    const hh = await db.query('INSERT INTO households (name) VALUES (?)', [`Benchmark household ${size}`]);
    const householdId = hh.insertId;
    await db.query(
      "INSERT INTO users (household_id, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, 'owner')",
      [householdId, email, DEMO_HASH, `Bench ${size}`]
    );
    await db.query('INSERT INTO household_settings (household_id) VALUES (?)', [householdId]);

    const random = rng(size);
    const BATCH = 1000;
    for (let start = 0; start < size; start += BATCH) {
      const count = Math.min(BATCH, size - start);
      const recipeRows = Array.from({ length: count }, (_, i) => [householdId, `Bench recipe ${start + i + 1}`]);
      const result = await db.query('INSERT INTO recipes (household_id, name) VALUES ?', [recipeRows]);
      const links = [];
      for (let i = 0; i < count; i++) {
        const recipeId = result.insertId + i;
        const n = 4 + Math.floor(random() * 5);
        const chosen = new Set();
        while (chosen.size < n) {
          chosen.add(ingredientIds[Math.floor(random() ** 2 * ingredientIds.length)]);
        }
        for (const ingredientId of chosen) links.push([recipeId, ingredientId]);
      }
      await db.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id) VALUES ?', [links]);
    }
    console.log(`Household #${householdId}: ${size} recipes, user ${email}`);
  }
} finally {
  await db.close();
}
