import { RecipeRepository } from './repositories/RecipeRepository.js';
import { UserRepository } from './repositories/UserRepository.js';
import { SettingsRepository } from './repositories/SettingsRepository.js';
import { ScoringStrategyRegistry } from './scoring/ScoringStrategyRegistry.js';
import { RecipeRecommender } from './services/RecipeRecommender.js';
import { RecipeService } from './services/RecipeService.js';
import { SettingsService } from './services/SettingsService.js';
import { CatalogService } from './services/CatalogService.js';
import { TokenService } from './auth/TokenService.js';
import { AuthService } from './auth/AuthService.js';
import { AuthController } from './controllers/AuthController.js';
import { RecipeController } from './controllers/RecipeController.js';
import { SettingsController } from './controllers/SettingsController.js';
import { CatalogController } from './controllers/CatalogController.js';

export function buildContainer({ jwt, repositories, strategies = ScoringStrategyRegistry.createDefault() }) {
  const { recipes, users, settings } = repositories;
  const tokenService = new TokenService(jwt);

  const recommender = new RecipeRecommender(recipes, settings, strategies);
  const recipeService = new RecipeService(recipes, settings);
  const settingsService = new SettingsService(settings, strategies);
  const authService = new AuthService(users, tokenService);

  return {
    tokenService,
    recommender,
    controllers: {
      auth: new AuthController(authService),
      recipes: new RecipeController(recommender, recipeService),
      settings: new SettingsController(settingsService),
      catalog: new CatalogController(new CatalogService(recipes)),
    },
  };
}

export function mysqlRepositories(db) {
  return {
    recipes: new RecipeRepository(db),
    users: new UserRepository(db),
    settings: new SettingsRepository(db),
  };
}
