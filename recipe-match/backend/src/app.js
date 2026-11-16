import express from 'express';

export function createApp(controller) {
  const app = express();
  app.use(express.json());

  app.get('/api/ingredients', controller.listIngredients);
  app.post('/api/recommendations', controller.recommend);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Įvyko serverio klaida.' });
  });

  return app;
}
