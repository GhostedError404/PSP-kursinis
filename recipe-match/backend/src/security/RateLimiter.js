export const RATE_LIMITS = {
  loginPerEmail: { name: 'login-email', windowMs: 15 * 60 * 1000, max: 10 },
  loginPerIp: { name: 'login-ip', windowMs: 15 * 60 * 1000, max: 30 },
  signupPerIp: { name: 'signup-ip', windowMs: 60 * 60 * 1000, max: 10 },
};

export class RateLimiter {
  #store;
  #clock;

  constructor({ store, clock = () => Date.now() }) {
    this.#store = store;
    this.#clock = clock;
  }

  #window(rule, key) {
    const now = this.#clock();
    const start = Math.floor(now / rule.windowMs) * rule.windowMs;
    const end = start + rule.windowMs;
    return { bucket: `${rule.name}:${key}:${start}`, expiresAt: new Date(end), now, end };
  }

  async check(rule, key) {
    const w = this.#window(rule, key);
    const hits = await this.#store.get(w.bucket, new Date(w.now));
    if (hits >= rule.max) {
      return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((w.end - w.now) / 1000)) };
    }
    return { blocked: false };
  }

  async hit(rule, key) {
    const w = this.#window(rule, key);
    await this.#store.increment(w.bucket, w.expiresAt, new Date(w.now));
  }
}

export class MemoryRateLimitStore {
  #buckets = new Map();

  async get(bucket, now) {
    const entry = this.#buckets.get(bucket);
    if (!entry || entry.expiresAt <= now) return 0;
    return entry.hits;
  }

  async increment(bucket, expiresAt, now) {
    const entry = this.#buckets.get(bucket);
    if (!entry || entry.expiresAt <= now) this.#buckets.set(bucket, { hits: 1, expiresAt });
    else entry.hits += 1;
  }
}

export class MySqlRateLimitStore {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async get(bucket, now) {
    const rows = await this.#db.query(
      'SELECT hits FROM rate_limit_hits WHERE bucket = ? AND expires_at > ?',
      [bucket, now]
    );
    return rows[0]?.hits ?? 0;
  }

  async increment(bucket, expiresAt, now) {
    await this.#db.query(
      `INSERT INTO rate_limit_hits (bucket, hits, expires_at) VALUES (?, 1, ?) AS new
       ON DUPLICATE KEY UPDATE hits = rate_limit_hits.hits + 1`,
      [bucket, expiresAt]
    );
    if (Math.random() < 0.02) {
      await this.#db.query('DELETE FROM rate_limit_hits WHERE expires_at <= ?', [now]);
    }
  }
}
