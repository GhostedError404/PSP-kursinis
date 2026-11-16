import mysql from 'mysql2/promise';

export class Database {
  #pool;

  constructor({ host, port, user, password, database }) {
    this.#pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      charset: 'utf8mb4',
      connectionLimit: 10,
    });
  }

  static fromEnv(env = process.env) {
    return new Database({
      host: env.DB_HOST ?? 'localhost',
      port: Number(env.DB_PORT ?? 3306),
      user: env.DB_USER ?? 'root',
      password: env.DB_PASSWORD ?? 'psw123!',
      database: env.DB_NAME ?? 'recipes_match',
    });
  }

  async query(sql, params = []) {
    const [rows] = await this.#pool.query(sql, params);
    return rows;
  }

  async close() {
    await this.#pool.end();
  }
}
