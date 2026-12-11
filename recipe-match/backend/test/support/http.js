import request from 'supertest';
import { DEMO_PASSWORD, USERS } from './inMemory.js';

export async function loginAs(app, userKey) {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: USERS[userKey].email, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`Login failed: ${res.status} ${res.text}`);
  return res.body.token;
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });
