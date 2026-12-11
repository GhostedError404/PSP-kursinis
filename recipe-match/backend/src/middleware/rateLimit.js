import { TooManyRequestsError } from '../errors/AppError.js';

export function rateLimit(limiter, rule, keyOf, { countWhen = () => true } = {}) {
  return async (req, res, next) => {
    try {
      const key = keyOf(req);
      if (!key) return next();
      const result = await limiter.check(rule, key);
      if (result.blocked) return next(new TooManyRequestsError(result.retryAfterSeconds));
      res.on('finish', () => {
        if (countWhen(res)) limiter.hit(rule, key).catch((err) => console.error('rate limit hit failed', err));
      });
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const byIp = (req) => req.ip;
export const byEmail = (req) =>
  typeof req.body?.email === 'string' && req.body.email.trim() ? req.body.email.trim().toLowerCase() : null;
export const failedLogin = (res) => res.statusCode === 401;
