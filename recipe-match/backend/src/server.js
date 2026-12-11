import 'dotenv/config';
import { loadConfig, describeConfig } from './config/env.js';
import { Database } from './config/Database.js';
import { buildContainer, mysqlRepositories } from './container.js';
import { createApp } from './app.js';

const config = loadConfig();
console.log('Configuration from environment variables:', describeConfig(config));

const db = new Database(config.db);
const { controllers, tokenService, rateLimiter } = buildContainer({
  jwt: config.jwt,
  repositories: mysqlRepositories(db),
});

const server = createApp({
  controllers,
  tokenService,
  rateLimiter,
  demoMode: config.demoMode,
  trustProxy: config.trustProxy,
  staticDir: config.staticDir,
}).listen(
  config.port,
  () => console.log(`Recipes Match API listening on http://localhost:${config.port}`)
);

const shutdown = () => {
  server.close(() => db.close().finally(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
