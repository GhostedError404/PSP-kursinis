import 'dotenv/config';
import { Database } from './config/Database.js';
import { RecipeRepository } from './repositories/RecipeRepository.js';
import { MatchCalculator } from './services/MatchCalculator.js';
import { RecipeRecommender } from './services/RecipeRecommender.js';
import { RecipeController } from './controllers/RecipeController.js';
import { createApp } from './app.js';

const db = Database.fromEnv();
const repository = new RecipeRepository(db);
const recommender = new RecipeRecommender(repository, new MatchCalculator());
const controller = new RecipeController(recommender, repository);

const port = Number(process.env.PORT ?? 3001);
createApp(controller).listen(port, () => {
  console.log(`Recipes Match API veikia: http://localhost:${port}`);
});
