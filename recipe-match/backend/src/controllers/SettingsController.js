export class SettingsController {
  #settings;

  constructor(settingsService) {
    this.#settings = settingsService;
  }

  get = async (req, res) => {
    res.json({
      settings: await this.#settings.get(req.auth.householdId),
      strategies: this.#settings.availableStrategies(),
    });
  };

  update = async (req, res) => {
    res.json({ settings: await this.#settings.update(req.auth.householdId, req.body) });
  };
}
