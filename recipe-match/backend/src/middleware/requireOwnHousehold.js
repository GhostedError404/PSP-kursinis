import { ForbiddenError } from '../errors/AppError.js';

export function requireOwnHousehold(req, _res, next) {
  const requested = Number(req.params.householdId);
  if (!Number.isInteger(requested) || requested !== req.auth.householdId) {
    return next(new ForbiddenError("You do not have access to this household's data."));
  }
  next();
}
