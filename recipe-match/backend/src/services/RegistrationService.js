import bcrypt from 'bcryptjs';
import { ValidationError } from '../errors/AppError.js';
import { normalizeEmail, requireName, validatePassword } from '../auth/validation.js';
import { normalizeInviteCode } from '../auth/inviteCode.js';
import { AuthService } from '../auth/AuthService.js';

const BCRYPT_ROUNDS = 10;

export class RegistrationService {
  #households;
  #users;
  #tokens;
  #clock;

  constructor(householdRepository, userRepository, tokenService, clock = () => Date.now()) {
    this.#households = householdRepository;
    this.#users = userRepository;
    this.#tokens = tokenService;
    this.#clock = clock;
  }

  async register(input) {
    const email = normalizeEmail(input?.email);
    const password = validatePassword(input?.password);
    const displayName = requireName(input?.displayName, 'Your name');
    const householdName = requireName(input?.householdName, 'Household name');
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const userId = await this.#households.createWithOwner({ householdName, email, passwordHash, displayName });
    return this.#session(userId);
  }

  async join(input) {
    const code = normalizeInviteCode(input?.inviteCode);
    const email = normalizeEmail(input?.email);
    const password = validatePassword(input?.password);
    const displayName = requireName(input?.displayName, 'Your name');
    if (!code) throw new ValidationError('Invalid or expired invite code.');
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const userId = await this.#households.joinWithInvite({
      code,
      now: new Date(this.#clock()),
      email,
      passwordHash,
      displayName,
    });
    if (!userId) throw new ValidationError('Invalid or expired invite code.');
    return this.#session(userId);
  }

  async #session(userId) {
    const user = await this.#users.findById(userId);
    return { token: this.#tokens.issue(user), user: AuthService.publicUser(user) };
  }
}
