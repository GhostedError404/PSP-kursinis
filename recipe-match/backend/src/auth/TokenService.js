import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../errors/AppError.js';

export class TokenService {
  #secret;
  #expiresIn;

  constructor({ secret, expiresIn }) {
    this.#secret = secret;
    this.#expiresIn = expiresIn;
  }

  issue(user) {
    return jwt.sign(
      { hid: user.householdId, role: user.role, name: user.displayName },
      this.#secret,
      { subject: String(user.id), expiresIn: this.#expiresIn, algorithm: 'HS256' }
    );
  }

  verify(token) {
    try {
      const payload = jwt.verify(token, this.#secret, { algorithms: ['HS256'] });
      return {
        userId: Number(payload.sub),
        householdId: Number(payload.hid),
        role: payload.role,
        name: payload.name,
      };
    } catch {
      throw new UnauthorizedError('Invalid or expired login token.');
    }
  }
}
