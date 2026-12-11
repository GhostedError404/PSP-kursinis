import { RecipeRepository } from './repositories/RecipeRepository.js';
import { UserRepository } from './repositories/UserRepository.js';
import { SettingsRepository } from './repositories/SettingsRepository.js';
import { HouseholdRepository } from './repositories/HouseholdRepository.js';
import { ScoringStrategyRegistry } from './scoring/ScoringStrategyRegistry.js';
import { RecipeRecommender } from './services/RecipeRecommender.js';
import { RecipeService } from './services/RecipeService.js';
import { SettingsService } from './services/SettingsService.js';
import { CatalogService } from './services/CatalogService.js';
import { RegistrationService } from './services/RegistrationService.js';
import { HouseholdService } from './services/HouseholdService.js';
import { TokenService } from './auth/TokenService.js';
import { AuthService } from './auth/AuthService.js';
import { AuthController } from './controllers/AuthController.js';
import { RecipeController } from './controllers/RecipeController.js';
import { SettingsController } from './controllers/SettingsController.js';
import { CatalogController } from './controllers/CatalogController.js';
import { HouseholdController } from './controllers/HouseholdController.js';
import { RateLimiter, MySqlRateLimitStore } from './security/RateLimiter.js';

export function buildContainer({
  jwt,
  repositories,
  strategies = ScoringStrategyRegistry.createDefault(),
  clock = () => Date.now(),
}) {
  const { recipes, users, settings, households, rateLimits } = repositories;
  const tokenService = new TokenService(jwt);

  const recommender = new RecipeRecommender(recipes, settings, strategies);
  const recipeService = new RecipeService(recipes, settings);
  const settingsService = new SettingsService(settings, strategies);
  const authService = new AuthService(users, tokenService);
  const registrationService = new RegistrationService(households, users, tokenService, clock);
  const householdService = new HouseholdService(households, users, clock);

  return {
    tokenService,
    recommender,
    rateLimiter: new RateLimiter({ store: rateLimits, clock }),
    controllers: {
      auth: new AuthController(authService, registrationService),
      recipes: new RecipeController(recommender, recipeService),
      settings: new SettingsController(settingsService),
      catalog: new CatalogController(new CatalogService(recipes)),
      households: new HouseholdController(householdService),
    },
  };
}

export function mysqlRepositories(db) {
  return {
    recipes: new RecipeRepository(db),
    users: new UserRepository(db),
    settings: new SettingsRepository(db),
    households: new HouseholdRepository(db),
    rateLimits: new MySqlRateLimitStore(db),
  };
}
