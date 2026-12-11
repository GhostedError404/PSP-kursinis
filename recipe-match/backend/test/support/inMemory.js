import { Recipe } from '../../src/models/Recipe.js';
import { HouseholdSettings } from '../../src/models/HouseholdSettings.js';
import { IngredientSet } from '../../src/models/IngredientSet.js';
import { buildContainer } from '../../src/container.js';
import { ConflictError } from '../../src/errors/AppError.js';
import { MemoryRateLimitStore } from '../../src/security/RateLimiter.js';
import { createApp } from '../../src/app.js';

export class InMemoryRecipeRepository {
  #rows = [];
  #staples;
  #nextId = 1;

  constructor(staples = []) {
    this.#staples = staples;
  }

  add(householdId, name, ingredients, details = {}) {
    const recipe = new Recipe(this.#nextId++, name, ingredients, this.#staples, {
      ...details,
      isPublic: householdId === null,
    });
    this.#rows.push({ householdId, recipe });
    return recipe;
  }

  #visible(householdId, includePublic) {
    return this.#rows
      .filter((r) => r.householdId === householdId || (includePublic && r.householdId === null))
      .map((r) => r.recipe);
  }

  async findIngredientNames(householdId, includePublic = false) {
    const names = new Set(this.#visible(householdId, includePublic).flatMap((r) => r.toJSON().ingredients));
    return [...names].sort((a, b) => a.localeCompare(b, 'en'));
  }

  async findCandidatesByIngredients(householdId, available, includePublic = false) {
    return this.#visible(householdId, includePublic).filter((r) => r.ingredients.intersect(available).size > 0);
  }

  async findAllByHousehold(householdId) {
    return this.#visible(householdId, false).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }

  async findById(householdId, id) {
    return this.#visible(householdId, false).find((r) => r.id === id) ?? null;
  }

  async findPublicById(id) {
    return this.#visible(undefined, true).find((r) => r.id === id) ?? null;
  }

  async searchPublic({ query = null, category = null, limit = 24, offset = 0 }) {
    const all = this.#visible(undefined, true)
      .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()))
      .filter((r) => !category || r.category === category)
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    return { total: all.length, recipes: all.slice(offset, offset + limit) };
  }

  async findPublicCategories() {
    const counts = new Map();
    for (const r of this.#visible(undefined, true)) {
      if (r.category) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
    }
    return [...counts].sort().map(([name, count]) => ({ name, count }));
  }

  async create(householdId, { name, ingredients, instructions = null }) {
    return this.add(householdId, name, ingredients, { instructions });
  }

  async delete(householdId, id) {
    const index = this.#rows.findIndex((r) => r.householdId === householdId && r.recipe.id === id);
    if (index === -1) return false;
    this.#rows.splice(index, 1);
    return true;
  }
}

export class InMemorySettingsRepository {
  #byHousehold = new Map();

  async findByHousehold(householdId) {
    return this.#byHousehold.get(householdId) ?? HouseholdSettings.defaults(householdId);
  }

  async save(settings) {
    this.#byHousehold.set(settings.householdId, settings);
  }
}

export class InMemoryUserRepository {
  #users = [];
  #households = new Map();
  #nextHouseholdId = 1;

  addHousehold(name, id = this.#nextHouseholdId) {
    this.#households.set(id, name);
    this.#nextHouseholdId = Math.max(this.#nextHouseholdId, id + 1);
    return id;
  }

  emailTaken(email) {
    return this.#users.some((u) => u.email === email);
  }

  add(user) {
    if (this.emailTaken(user.email)) throw new ConflictError('An account with this email already exists.');
    const row = { id: this.#users.length + 1, ...user };
    this.#users.push(row);
    return row.id;
  }

  #view(user) {
    return user ? { ...user, householdName: this.#households.get(user.householdId) } : null;
  }

  async findByEmail(email) {
    return this.#view(this.#users.find((u) => u.email === email));
  }

  async findById(id) {
    return this.#view(this.#users.find((u) => u.id === id));
  }

  async findByHousehold(householdId) {
    return this.#users.filter((u) => u.householdId === householdId).map((u) => this.#view(u));
  }
}

export class InMemoryHouseholdRepository {
  #users;
  #settings;
  #invites = new Map();

  constructor(users, settings) {
    this.#users = users;
    this.#settings = settings;
  }

  async createWithOwner({ householdName, email, passwordHash, displayName }) {
    if (this.#users.emailTaken(email)) throw new ConflictError('An account with this email already exists.');
    const householdId = this.#users.addHousehold(householdName);
    const userId = this.#users.add({ householdId, email, passwordHash, displayName, role: 'owner' });
    await this.#settings.save(HouseholdSettings.defaults(householdId));
    return userId;
  }

  async joinWithInvite({ code, now, email, passwordHash, displayName }) {
    const invite = this.#invites.get(code);
    if (!invite || invite.usedAt || invite.expiresAt <= now) return null;
    const userId = this.#users.add({ householdId: invite.householdId, email, passwordHash, displayName, role: 'member' });
    invite.usedAt = now;
    invite.usedBy = userId;
    return userId;
  }

  async createInvite({ code, householdId, createdBy, expiresAt }) {
    this.#invites.set(code, { code, householdId, createdBy, expiresAt, createdAt: new Date(), usedAt: null });
  }

  async listActiveInvites(householdId, now) {
    return [...this.#invites.values()]
      .filter((i) => i.householdId === householdId && !i.usedAt && i.expiresAt > now)
      .reverse()
      .map((i) => ({ code: i.code, expiresAt: i.expiresAt, createdAt: i.createdAt }));
  }

  async revokeInvite(householdId, code) {
    const invite = this.#invites.get(code);
    if (!invite || invite.householdId !== householdId || invite.usedAt) return false;
    this.#invites.delete(code);
    return true;
  }
}

const DEMO_HASH = '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde';
export const DEMO_PASSWORD = 'demo123';
export const STAPLES = ['Oil', 'Salt'];

const SHARED_RECIPES = [
  ['Chicken Stew', ['Chicken', 'Rice', 'Carrots', 'Onion']],
  ['Chicken Salad', ['Chicken', 'Rice', 'Cucumber', 'Bell Pepper']],
  ['Roast Chicken', ['Chicken', 'Potatoes', 'Carrots', 'Oil', 'Salt']],
  ['Chicken Pilaf', ['Chicken', 'Rice', 'Carrots', 'Onion', 'Garlic', 'Oil']],
  ['Mac and Cheese', ['Pasta', 'Cheese']],
  ['Stuffed Peppers', ['Bell Pepper', 'Rice', 'Beef', 'Onion', 'Tomatoes']],
  ['Thin Pancakes', ['Flour', 'Milk', 'Eggs', 'Oil', 'Salt']],
  ['Cheese Omelette', ['Eggs', 'Milk', 'Cheese', 'Salt']],
  ['Mashed Potatoes', ['Potatoes', 'Milk', 'Butter', 'Salt']],
  ['Beef Stew', ['Beef', 'Potatoes', 'Carrots', 'Onion']],
  ['Tomato Soup', ['Tomatoes', 'Onion', 'Garlic', 'Sour Cream']],
  ['Cabbage Stew', ['Cabbage', 'Carrots', 'Onion', 'Potatoes']],
];

export const HH = { PETRAICIAI: 1, KAZLAUSKAI: 2 };

export const USERS = {
  jonas: { email: 'jonas@petraiciai.test', householdId: 1, role: 'owner' },
  ona: { email: 'ona@petraiciai.test', householdId: 1, role: 'member' },
  rasa: { email: 'rasa@kazlauskai.test', householdId: 2, role: 'owner' },
  tomas: { email: 'tomas@kazlauskai.test', householdId: 2, role: 'member' },
};

export const PUBLIC_RECIPES = [
  ['Chicken Fried Rice', ['Chicken', 'Rice', 'Eggs', 'Spring Onions', 'Soy Sauce'], 'Chicken'],
  ['Pancakes', ['Flour', 'Milk', 'Eggs', 'Sugar'], 'Dessert'],
  ['Beef Stroganoff', ['Beef', 'Mushrooms', 'Onion', 'Sour Cream'], 'Beef'],
];

export function seededRepositories({ withPublic = false } = {}) {
  const recipes = new InMemoryRecipeRepository(STAPLES);
  for (const hh of [HH.PETRAICIAI, HH.KAZLAUSKAI]) {
    for (const [name, ingredients] of SHARED_RECIPES) recipes.add(hh, name, ingredients);
  }
  recipes.add(HH.PETRAICIAI, 'Potato Dumplings', ['Potatoes', 'Beef', 'Onion', 'Sour Cream', 'Salt']);
  recipes.add(HH.KAZLAUSKAI, 'Cold Beetroot Soup', ['Beetroot', 'Kefir', 'Cucumber', 'Eggs', 'Dill']);
  if (withPublic) {
    for (const [name, ingredients, category] of PUBLIC_RECIPES) {
      recipes.add(null, name, ingredients, { category, instructions: `How to make ${name}.` });
    }
  }

  const users = new InMemoryUserRepository();
  users.addHousehold('Petraitis family', HH.PETRAICIAI);
  users.addHousehold('Kazlauskas family', HH.KAZLAUSKAI);
  for (const [key, u] of Object.entries(USERS)) {
    users.add({ ...u, passwordHash: DEMO_HASH, displayName: key });
  }
  const settings = new InMemorySettingsRepository();
  return {
    recipes,
    users,
    settings,
    households: new InMemoryHouseholdRepository(users, settings),
    rateLimits: new MemoryRateLimitStore(),
  };
}

export const TEST_JWT = { secret: 'test-secret-at-least-16-chars', expiresIn: '1h' };

export function buildTestApp(repositories = seededRepositories(), { demoMode = false, clock } = {}) {
  const { controllers, tokenService, rateLimiter } = buildContainer({ jwt: TEST_JWT, repositories, clock });
  return createApp({ controllers, tokenService, rateLimiter, demoMode });
}

export function testClock(startIso = '2026-12-11T10:00:00Z') {
  let now = Date.parse(startIso);
  const clock = () => now;
  clock.advance = (ms) => {
    now += ms;
  };
  return clock;
}

export const set = (...names) => new IngredientSet(names);
