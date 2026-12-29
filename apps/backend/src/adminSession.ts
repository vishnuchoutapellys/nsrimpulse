import { createHmac, timingSafeEqual } from 'node:crypto';

export function adminCredentialVersion(secret: string, passwordHash: string) {
  return createHmac('sha256', secret).update('admin-session:').update(passwordHash).digest('hex');
}

export function adminCredentialMatches(secret: string, passwordHash: string, version: string) {
  const expected = Buffer.from(adminCredentialVersion(secret, passwordHash), 'hex');
  const actual = Buffer.from(version, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
