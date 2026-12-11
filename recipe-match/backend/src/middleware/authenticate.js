import { UnauthorizedError } from '../errors/AppError.js';

export function authenticate(tokenService) {
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return next(new UnauthorizedError());
    }
    try {
      req.auth = tokenService.verify(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
