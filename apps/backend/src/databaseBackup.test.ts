import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { spawnSync } from 'node:child_process';
import { createSuperAdminRouter } from './adminRoutes.js';
import { createDatabaseBackup } from './databaseBackup.js';

const secret = 'backup-test-secret';
const testUrl = process.env.BACKUP_TEST_DATABASE_URL;
const dumpPath = process.env.BACKUP_TEST_PG_DUMP;
const restorePath = process.env.BACKUP_TEST_PG_RESTORE;
const psqlPath = process.env.BACKUP_TEST_PSQL;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('database backup', () => {
  it('rejects invalid configuration and unavailable executables', async () => {
    const signal = new AbortController().signal;
    await expect(createDatabaseBackup(undefined, 'pg_dump', signal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
    await expect(createDatabaseBackup('postgres://localhost/test?unexpected=value', 'pg_dump', signal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
    await expect(createDatabaseBackup('postgres://localhost/test', 'missing-pg-dump-test-binary', signal)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    const cancelled = new AbortController();
    cancelled.abort();
    await expect(createDatabaseBackup('postgres://localhost/test', 'pg_dump', cancelled.signal)).rejects.toMatchObject({ code: 'CANCELLED' });
  });

  it('restricts downloads to Super Admins and reports disabled and failed backups', async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', secret);
    vi.stubEnv('DATABASE_BACKUP_ENABLED', 'false');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('NODE_ENV', 'test');
    const prisma = new PrismaClient();
    vi.spyOn(prisma.user, 'findFirst').mockResolvedValue({ id: 'super-1', passwordHash: 'hash' } as never);
    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
    const audit = vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);
    const app = express();
    app.use('/super-admin', createSuperAdminRouter(prisma));
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start');
    const endpoint = `http://127.0.0.1:${address.port}/super-admin/database-backup`;
    const token = (role: 'SUPER_ADMIN' | 'COLLEGE_ADMIN') => jwt.sign({ userId: 'super-1', adminId: 'SUPER-001', role }, secret);
    const request = (accessToken?: string) => fetch(endpoint, { method: 'POST', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
    try {
      expect((await request()).status).toBe(401);
      expect((await request(token('COLLEGE_ADMIN'))).status).toBe(403);
      expect((await request(token('SUPER_ADMIN'))).status).toBe(503);
      expect(audit).not.toHaveBeenCalled();
      vi.stubEnv('DATABASE_BACKUP_ENABLED', 'true');
      vi.stubEnv('DATABASE_URL', 'postgres://localhost/unused');
      vi.stubEnv('DATABASE_BACKUP_PG_DUMP', 'missing-pg-dump-test-binary');
      const failed = await request(token('SUPER_ADMIN'));
      expect(failed.status).toBe(503);
      expect(await failed.json()).toMatchObject({ error: { code: 'BACKUP_UNAVAILABLE' } });
      expect(audit).toHaveBeenCalledOnce();
      vi.stubEnv('VERCEL', '1');
      expect((await request(token('SUPER_ADMIN'))).status).toBe(503);
      expect(audit).toHaveBeenCalledOnce();
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await prisma.$disconnect();
    }
  });

  it.skipIf(!testUrl || !dumpPath || !restorePath || !psqlPath)('creates a backup that restores into a separate isolated database', async () => {
    const url = new URL(testUrl!);
    if (url.hostname !== '127.0.0.1' || url.port !== '55440' || url.pathname !== '/nsr_backup_test') {
      throw new Error('Backup tests require the isolated local nsr_backup_test database on port 55440');
    }
    vi.stubEnv('JWT_ACCESS_SECRET', secret);
    vi.stubEnv('DATABASE_BACKUP_ENABLED', 'true');
    vi.stubEnv('DATABASE_BACKUP_PG_DUMP', dumpPath!);
    vi.stubEnv('DATABASE_URL', testUrl!);
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('NODE_ENV', 'test');
    const prisma = new PrismaClient();
    vi.spyOn(prisma.user, 'findFirst').mockResolvedValue({ id: 'super-1', passwordHash: 'hash' } as never);
    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);
    const app = express();
    app.use('/super-admin', createSuperAdminRouter(prisma));
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start');
    let backup: Buffer;
    try {
      const token = jwt.sign({ userId: 'super-1', adminId: 'SUPER-001', role: 'SUPER_ADMIN' }, secret);
      const response = await fetch(`http://127.0.0.1:${address.port}/super-admin/database-backup`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      backup = Buffer.from(await response.arrayBuffer());
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await prisma.$disconnect();
    }
    expect(backup.subarray(0, 5).toString('ascii')).toBe('PGDMP');
    url.pathname = '/nsr_backup_restore_test';
    const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: '55440', PGUSER: 'postgres', PGDATABASE: 'nsr_backup_restore_test', PGSSLMODE: 'disable' };
    const restored = spawnSync(restorePath!, ['--exit-on-error', '--no-owner', '--no-acl', '--dbname', 'nsr_backup_restore_test'], { input: backup, env, encoding: 'utf8' });
    expect(restored.status, restored.stderr).toBe(0);
    const query = spawnSync(psqlPath!, ['-X', '-A', '-t', '-c', 'SELECT value FROM backup_test'], { env, encoding: 'utf8' });
    expect(query.status, query.stderr).toBe(0);
    expect(query.stdout.trim()).toBe('sample-data-recovery-check');
  }, 30_000);

  it.skipIf(!testUrl || !dumpPath || !psqlPath)('rejects a backup exceeding the download size limit', async () => {
    const url = new URL(testUrl!);
    if (url.hostname !== '127.0.0.1' || url.port !== '55440' || url.pathname !== '/nsr_backup_test') {
      throw new Error('Backup tests require the isolated local nsr_backup_test database on port 55440');
    }
    const env = { ...process.env, PGHOST: '127.0.0.1', PGPORT: '55440', PGUSER: 'postgres', PGDATABASE: 'nsr_backup_test', PGSSLMODE: 'disable' };
    const sql = "CREATE TABLE backup_large (value text); INSERT INTO backup_large SELECT string_agg(md5(i::text), '') FROM generate_series(1, 200000) AS i";
    const fixture = spawnSync(psqlPath!, ['-X', '-v', 'ON_ERROR_STOP=1', '-c', sql], { env, encoding: 'utf8' });
    expect(fixture.status, fixture.stderr).toBe(0);
    await expect(createDatabaseBackup(testUrl, dumpPath, new AbortController().signal)).rejects.toMatchObject({ code: 'TOO_LARGE' });
  }, 30_000);
});
