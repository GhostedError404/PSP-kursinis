import { ValidationError } from '../errors/AppError.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 150) throw new ValidationError('Enter a valid email address.');
  return email;
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw new ValidationError('The password must be at least 8 characters long.');
  }
  if (Buffer.byteLength(value, 'utf8') > 72) {
    throw new ValidationError('The password is too long (at most 72 bytes).');
  }
  return value;
}

export function requireName(value, label) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length === 0 || name.length > 100) throw new ValidationError(`${label} is required (up to 100 characters).`);
  return name;
}
