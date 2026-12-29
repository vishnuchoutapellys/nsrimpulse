import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { databaseUrlWithPoolLimit, isDatabaseCapacityError } from './database.js';

describe('database connection pool', () => {
  it('limits each instance to one connection unless an explicit limit is configured', () => {
    const defaultUrl = new URL(databaseUrlWithPoolLimit('postgresql://user:password@localhost:5432/example?sslmode=require')!);
    expect(defaultUrl.searchParams.get('connection_limit')).toBe('1');
    expect(defaultUrl.searchParams.get('sslmode')).toBe('require');
    const configuredUrl = new URL(databaseUrlWithPoolLimit('postgresql://user:password@localhost/example?connection_limit=3&pool_timeout=20')!);
    expect(configuredUrl.searchParams.get('connection_limit')).toBe('3');
    expect(configuredUrl.searchParams.get('pool_timeout')).toBe('20');
    expect(databaseUrlWithPoolLimit(undefined)).toBeUndefined();
    expect(() => databaseUrlWithPoolLimit('invalid')).toThrow('DATABASE_URL must be a valid PostgreSQL connection URL.');
  });

  it('recognizes capacity errors without treating unrelated failures as database exhaustion', () => {
    expect(isDatabaseCapacityError(new Prisma.PrismaClientKnownRequestError('busy', { code: 'P2037', clientVersion: 'test' }))).toBe(true);
    expect(isDatabaseCapacityError(new Prisma.PrismaClientKnownRequestError('timeout', { code: 'P2024', clientVersion: 'test' }))).toBe(true);
    expect(isDatabaseCapacityError(new Prisma.PrismaClientInitializationError('FATAL: too many connections', 'test'))).toBe(true);
    expect(isDatabaseCapacityError(new Prisma.PrismaClientInitializationError('Authentication failed', 'test'))).toBe(false);
    expect(isDatabaseCapacityError(new Error('too many connections'))).toBe(false);
  });
});
