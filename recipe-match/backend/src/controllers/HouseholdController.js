export class HouseholdController {
  #households;

  constructor(householdService) {
    this.#households = householdService;
  }

  members = async (req, res) => {
    res.json({ members: await this.#households.members(req.auth.householdId) });
  };

  listInvites = async (req, res) => {
    res.json({ invites: await this.#households.listInvites(req.auth.householdId) });
  };

  createInvite = async (req, res) => {
    res.status(201).json({ invite: await this.#households.createInvite(req.auth.householdId, req.auth.userId) });
  };

  revokeInvite = async (req, res) => {
    await this.#households.revokeInvite(req.auth.householdId, req.params.code);
    res.status(204).end();
  };
}
