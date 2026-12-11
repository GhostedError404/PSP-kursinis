import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { authenticate } from './middleware/authenticate.js';
import { requireOwnHousehold } from './middleware/requireOwnHousehold.js';
import { requireRole } from './middleware/requireRole.js';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimit, byEmail, byIp, failedLogin } from './middleware/rateLimit.js';
import { RATE_LIMITS } from './security/RateLimiter.js';
import { NotFoundError } from './errors/AppError.js';

const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

export function createApp({
  controllers,
  tokenService,
  rateLimiter,
  demoMode = false,
  trustProxy = 1,
  staticDir = null,
}) {
  const { auth, recipes, settings, catalog, households } = controllers;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(express.json({ limit: '100kb' }));

  const servedBy = os.hostname();
  app.use((_req, res, next) => {
    res.set('X-Served-By', servedBy);
    next();
  });

  const api = express.Router();
  api.get('/health', (_req, res) => res.json({ status: 'ok' }));
  api.get('/config', (_req, res) => res.json({ demoMode }));

  const loginLimits = [
    rateLimit(rateLimiter, RATE_LIMITS.loginPerEmail, byEmail, { countWhen: failedLogin }),
    rateLimit(rateLimiter, RATE_LIMITS.loginPerIp, byIp, { countWhen: failedLogin }),
  ];
  const signupLimit = rateLimit(rateLimiter, RATE_LIMITS.signupPerIp, byIp);
  api.post('/auth/login', ...loginLimits, wrap(auth.login));
  api.post('/auth/register', signupLimit, wrap(auth.register));
  api.post('/auth/join', signupLimit, wrap(auth.join));

  api.get('/catalog', wrap(catalog.search));
  api.get('/catalog/categories', wrap(catalog.categories));
  api.get('/catalog/:recipeId', wrap(catalog.get));

  api.use(authenticate(tokenService));
  api.get('/me', wrap(auth.me));

  const household = express.Router({ mergeParams: true });
  household.use(requireOwnHousehold);
  household.get('/ingredients', wrap(recipes.listIngredients));
  household.get('/recipes', wrap(recipes.listRecipes));
  household.get('/recipes/:recipeId', wrap(recipes.getRecipe));
  household.post('/recipes', requireRole('owner'), wrap(recipes.createRecipe));
  household.delete('/recipes/:recipeId', requireRole('owner'), wrap(recipes.deleteRecipe));
  household.post('/recommendations', wrap(recipes.recommend));
  household.get('/settings', wrap(settings.get));
  household.put('/settings', requireRole('owner'), wrap(settings.update));
  household.get('/members', wrap(households.members));
  household.get('/invites', requireRole('owner'), wrap(households.listInvites));
  household.post('/invites', requireRole('owner'), wrap(households.createInvite));
  household.delete('/invites/:code', requireRole('owner'), wrap(households.revokeInvite));

  api.use('/households/:householdId', household);
  api.use((_req, _res, next) => next(new NotFoundError('No such API endpoint.')));
  app.use('/api', api);

  if (staticDir) {
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
