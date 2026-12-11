export function loadConfig(env = process.env) {
  const missing = [];
  const required = (name) => {
    const value = env[name];
    if (value === undefined || value === '') missing.push(name);
    return value;
  };

  const config = {
    port: Number(env.PORT ?? 3001),
    db: {
      host: env.DB_HOST ?? 'localhost',
      port: Number(env.DB_PORT ?? 3306),
      user: required('DB_USER'),
      password: env.DB_PASSWORD ?? '',
      database: required('DB_NAME'),
      ssl: env.DB_SSL === 'true',
    },
    jwt: {
      secret: required('JWT_SECRET'),
      expiresIn: env.JWT_EXPIRES_IN ?? '8h',
    },
    staticDir: env.STATIC_DIR || null,
  };

  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }
  if (config.jwt.secret.length < 16) {
    throw new Error('JWT_SECRET must be at least 16 characters long.');
  }
  return config;
}

export function describeConfig(config) {
  return {
    PORT: config.port,
    DB_HOST: config.db.host,
    DB_PORT: config.db.port,
    DB_NAME: config.db.database,
    DB_USER: config.db.user,
    DB_PASSWORD: config.db.password ? '***' : '(empty)',
    JWT_SECRET: `*** (${config.jwt.secret.length} chars)`,
    JWT_EXPIRES_IN: config.jwt.expiresIn,
    STATIC_DIR: config.staticDir ?? '(not used)',
  };
}
