export class AuthController {
  #auth;

  constructor(authService) {
    this.#auth = authService;
  }

  login = async (req, res) => {
    res.json(await this.#auth.login(req.body?.email, req.body?.password));
  };

  me = async (req, res) => {
    res.json({ user: await this.#auth.me(req.auth.userId) });
  };
}
