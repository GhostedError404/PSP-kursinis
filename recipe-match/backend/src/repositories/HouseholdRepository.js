import { ConflictError } from '../errors/AppError.js';

const DUPLICATE_EMAIL = 'An account with this email already exists.';

export class HouseholdRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async createWithOwner({ householdName, email, passwordHash, displayName }) {
    return this.#db.transaction(async (tx) => {
      const household = await tx.query('INSERT INTO households (name) VALUES (?)', [householdName]);
      const userId = await insertUser(tx, household.insertId, email, passwordHash, displayName, 'owner');
      await tx.query('INSERT INTO household_settings (household_id) VALUES (?)', [household.insertId]);
      return userId;
    });
  }

  async joinWithInvite({ code, now, email, passwordHash, displayName }) {
    return this.#db.transaction(async (tx) => {
      const [invite] = await tx.query(
        `SELECT household_id FROM household_invites
          WHERE code = ? AND used_at IS NULL AND expires_at > ? FOR UPDATE`,
        [code, now]
      );
      if (!invite) return null;
      const userId = await insertUser(tx, invite.household_id, email, passwordHash, displayName, 'member');
      await tx.query('UPDATE household_invites SET used_by = ?, used_at = ? WHERE code = ?', [userId, now, code]);
      return userId;
    });
  }

  async createInvite({ code, householdId, createdBy, expiresAt }) {
    await this.#db.query(
      'INSERT INTO household_invites (code, household_id, created_by, expires_at) VALUES (?, ?, ?, ?)',
      [code, householdId, createdBy, expiresAt]
    );
  }

  async listActiveInvites(householdId, now) {
    const rows = await this.#db.query(
      `SELECT code, expires_at, created_at FROM household_invites
        WHERE household_id = ? AND used_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC`,
      [householdId, now]
    );
    return rows.map((r) => ({ code: r.code, expiresAt: r.expires_at, createdAt: r.created_at }));
  }

  async revokeInvite(householdId, code) {
    const result = await this.#db.query(
      'DELETE FROM household_invites WHERE code = ? AND household_id = ? AND used_at IS NULL',
      [code, householdId]
    );
    return result.affectedRows > 0;
  }
}

async function insertUser(tx, householdId, email, passwordHash, displayName, role) {
  try {
    const result = await tx.query(
      'INSERT INTO users (household_id, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?)',
      [householdId, email, passwordHash, displayName, role]
    );
    return result.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new ConflictError(DUPLICATE_EMAIL);
    throw err;
  }
}
