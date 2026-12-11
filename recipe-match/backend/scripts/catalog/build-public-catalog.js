import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2';
import { INGREDIENT_MAP, STAPLES } from './ingredientMap.js';

const API = 'https://www.themealdb.com/api/json/v1/1/search.php?f=';
const OUT = fileURLToPath(new URL('../../../database/public-recipes.sql', import.meta.url));
const MAX = { name: 150, ingredient: 100, measure: 200, instructions: 10000, url: 500 };

async function download() {
  const meals = new Map();
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const res = await fetch(API + letter);
    if (!res.ok) throw new Error(`TheMealDB ${letter}: HTTP ${res.status}`);
    for (const meal of (await res.json()).meals ?? []) meals.set(meal.idMeal, meal);
  }
  return [...meals.values()];
}

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanText = (value, max) =>
  String(value ?? '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const titleCase = (s) => s.charAt(0).toLocaleUpperCase('en') + s.slice(1);
const collationKey = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const safeUrl = (u) => (/^https:\/\/[^\s'"<>]+$/.test(u ?? '') ? clean(u, MAX.url) : null);

function toRecipe(meal) {
  const byKey = new Map();
  for (let i = 1; i <= 20; i++) {
    const original = clean(meal[`strIngredient${i}`], MAX.ingredient);
    if (!original) continue;
    const mapped = INGREDIENT_MAP.get(original.toLowerCase());
    const name = mapped ?? titleCase(original.toLowerCase());
    const amount = clean(meal[`strMeasure${i}`], 80);
    const measure = mapped ? clean(`${amount} ${original.toLowerCase()}`, MAX.measure) : amount;
    const key = collationKey(name);
    if (!byKey.has(key)) byKey.set(key, { name, measures: [] });
    if (measure) byKey.get(key).measures.push(measure);
  }
  return {
    name: clean(meal.strMeal, MAX.name),
    category: clean(meal.strCategory, 60) || null,
    instructions: cleanText(meal.strInstructions, MAX.instructions),
    imageUrl: safeUrl(meal.strMealThumb),
    sourceUrl: safeUrl(meal.strSource) ?? `https://www.themealdb.com/meal/${encodeURIComponent(meal.idMeal)}`,
    ingredients: [...byKey.values()].map((i) => ({ name: i.name, measure: clean(i.measures.join('; '), MAX.measure) || null })),
  };
}

const fromIndex = process.argv.indexOf('--from');
const meals = fromIndex > -1 ? JSON.parse(readFileSync(process.argv[fromIndex + 1], 'utf8')) : await download();
const recipes = meals.map(toRecipe).filter((r) => r.name && r.ingredients.length > 0)
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

const ingredients = new Map();
for (const r of recipes) for (const i of r.ingredients) {
  const key = collationKey(i.name);
  if (!ingredients.has(key)) ingredients.set(key, i.name);
}

const e = mysql.escape;
const lines = [
  'SET NAMES utf8mb4;',
  '',
  'INSERT IGNORE INTO ingredients (name, is_staple) VALUES',
  [...ingredients.values()].sort().map((n) => `  (${e(n)}, ${STAPLES.has(n) ? 'TRUE' : 'FALSE'})`).join(',\n') + ';',
  `UPDATE ingredients SET is_staple = TRUE WHERE name IN (${[...STAPLES].map(e).join(', ')});`,
  '',
];
for (const r of recipes) {
  lines.push(
    `INSERT INTO recipes (household_id, name, category, instructions, image_url, source_url) VALUES (NULL, ${e(r.name)}, ${e(r.category)}, ${e(r.instructions)}, ${e(r.imageUrl)}, ${e(r.sourceUrl)});`,
    'SET @r = LAST_INSERT_ID();',
    'INSERT IGNORE INTO recipe_ingredients (recipe_id, ingredient_id, measure) VALUES',
    r.ingredients.map((i) => `  (@r, (SELECT id FROM ingredients WHERE name = ${e(i.name)}), ${e(i.measure)})`).join(',\n') + ';'
  );
}
writeFileSync(OUT, lines.join('\n') + '\n');

const mapped = [...ingredients.values()].filter((n) => [...INGREDIENT_MAP.values()].includes(n)).length;
console.log(`Recipes: ${recipes.length}, ingredients: ${ingredients.size} (canonical names: ${mapped})`);
console.log(`Written: ${OUT}`);
