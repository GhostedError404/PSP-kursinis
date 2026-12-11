const SELECT_USER = `
  SELECT u.id, u.household_id, u.email, u.password_hash, u.display_name, u.role, h.name AS household_name
    FROM users u
    JOIN households h ON h.id = u.household_id`;

export class UserRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  async findByEmail(email) {
    const rows = await this.#db.query(`${SELECT_USER} WHERE u.email = ?`, [email]);
    return rows[0] ? UserRepository.#toUser(rows[0]) : null;
  }

  async findByHousehold(householdId) {
    const rows = await this.#db.query(`${SELECT_USER} WHERE u.household_id = ? ORDER BY u.role DESC, u.display_name`, [
      householdId,
    ]);
    return rows.map((r) => UserRepository.#toUser(r));
  }

  async findById(id) {
    const rows = await this.#db.query(`${SELECT_USER} WHERE u.id = ?`, [id]);
    return rows[0] ? UserRepository.#toUser(rows[0]) : null;
  }

  static #toUser(row) {
    return {
      id: row.id,
      householdId: row.household_id,
      email: row.email,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      role: row.role,
      householdName: row.household_name,
    };
  }
}
