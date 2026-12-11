import mysql from 'mysql2/promise';

export class Database {
  #pool;

  constructor({ host, port, user, password, database, ssl = false }) {
    this.#pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      ssl: ssl ? { rejectUnauthorized: false } : undefined,
      charset: 'utf8mb4',
      timezone: 'Z',
      connectionLimit: 10,
    });
  }

  async query(sql, params = []) {
    const [rows] = await this.#pool.query(sql, params);
    return rows;
  }

  async transaction(work) {
    const conn = await this.#pool.getConnection();
    try {
      await conn.beginTransaction();
      const tx = {
        query: async (sql, params = []) => (await conn.query(sql, params))[0],
      };
      const result = await work(tx);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async close() {
    await this.#pool.end();
  }
}
