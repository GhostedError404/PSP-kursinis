import { ForbiddenError } from '../errors/AppError.js';

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.auth?.role)) {
      return next(new ForbiddenError('Only the household owner can perform this action.'));
    }
    next();
  };
}
