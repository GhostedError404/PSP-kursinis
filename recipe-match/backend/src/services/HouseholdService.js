import { NotFoundError, ValidationError } from '../errors/AppError.js';
import { formatInviteCode, generateInviteCode, normalizeInviteCode } from '../auth/inviteCode.js';

export class HouseholdService {
  static INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  static MAX_ACTIVE_INVITES = 20;

  #households;
  #users;
  #clock;

  constructor(householdRepository, userRepository, clock = () => Date.now()) {
    this.#households = householdRepository;
    this.#users = userRepository;
    this.#clock = clock;
  }

  async members(householdId) {
    const users = await this.#users.findByHousehold(householdId);
    return users.map((u) => ({ id: u.id, displayName: u.displayName, email: u.email, role: u.role }));
  }

  async listInvites(householdId) {
    const invites = await this.#households.listActiveInvites(householdId, new Date(this.#clock()));
    return invites.map((i) => ({ ...i, code: formatInviteCode(i.code) }));
  }

  async createInvite(householdId, createdBy) {
    const now = this.#clock();
    const active = await this.#households.listActiveInvites(householdId, new Date(now));
    if (active.length >= HouseholdService.MAX_ACTIVE_INVITES) {
      throw new ValidationError(`A household can have at most ${HouseholdService.MAX_ACTIVE_INVITES} active invites.`);
    }
    const code = generateInviteCode();
    const expiresAt = new Date(now + HouseholdService.INVITE_TTL_MS);
    await this.#households.createInvite({ code, householdId, createdBy, expiresAt });
    return { code: formatInviteCode(code), expiresAt };
  }

  async revokeInvite(householdId, rawCode) {
    const code = normalizeInviteCode(rawCode);
    if (!code || !(await this.#households.revokeInvite(householdId, code))) {
      throw new NotFoundError('Invite not found.');
    }
  }
}
