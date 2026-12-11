import bcrypt from 'bcryptjs';
import { UnauthorizedError, ValidationError } from '../errors/AppError.js';

const DUMMY_HASH = '$2a$10$HtgfvQQrY9/LOZyT22yP6eEz7YQXuPTcxVNIWpBamonUOE/77Wpde';

export class AuthService {
  #users;
  #tokens;

  constructor(userRepository, tokenService) {
    this.#users = userRepository;
    this.#tokens = tokenService;
  }

  async login(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw new ValidationError('Enter your email and password.');
    }
    const user = await this.#users.findByEmail(email.trim().toLowerCase());
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      throw new UnauthorizedError('Incorrect email or password.');
    }
    return { token: this.#tokens.issue(user), user: AuthService.publicUser(user) };
  }

  async me(userId) {
    const user = await this.#users.findById(userId);
    if (!user) throw new UnauthorizedError('User no longer exists.');
    return AuthService.publicUser(user);
  }

  static publicUser(user) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      household: { id: user.householdId, name: user.householdName },
    };
  }
}
