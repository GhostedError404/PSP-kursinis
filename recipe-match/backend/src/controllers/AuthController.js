export class AuthController {
  #auth;
  #registration;

  constructor(authService, registrationService) {
    this.#auth = authService;
    this.#registration = registrationService;
  }

  register = async (req, res) => {
    res.status(201).json(await this.#registration.register(req.body));
  };

  join = async (req, res) => {
    res.status(201).json(await this.#registration.join(req.body));
  };

  login = async (req, res) => {
    res.json(await this.#auth.login(req.body?.email, req.body?.password));
  };

  me = async (req, res) => {
    res.json({ user: await this.#auth.me(req.auth.userId) });
  };
}
