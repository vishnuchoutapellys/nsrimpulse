import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { createAdminPasswordRecoveryRouter } from './adminPasswordRecovery.js';
import { createAdminRouter, createSuperAdminRouter } from './adminRoutes.js';
import { adminCredentialVersion } from './adminSession.js';

const databaseUrl = process.env.RECOVERY_TEST_DATABASE_URL;
const enabled = Boolean(databaseUrl && process.env.RECOVERY_TEST_ISOLATED === '1');
const secret = 'isolated-recovery-test-secret';
const oldPassword = 'OldPassword1!';
const newPassword = 'NewPassword2!';

describe.skipIf(!enabled)('admin recovery against isolated PostgreSQL', () => {
  let prisma: PrismaClient;
  let server: Server;
  let base: string;
  let collegeId: string;
  const emails: Array<{ to: string; text: string }> = [];
  let failDelivery = false;
  let sequence = 0;
  const runId = randomBytes(4).toString('hex');
  const notifications = {
    sendEmail: async (to: string, _subject: string, text: string) => {
      if (failDelivery) throw new Error('test delivery failure');
      emails.push({ to, text });
    },
    sendSms: vi.fn(async () => { throw new Error('SMS must not be used'); })
  };

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (url.hostname !== '127.0.0.1' || url.port !== '55439' || url.pathname !== '/nsr_recovery_test') throw new Error('Recovery tests require the isolated local nsr_recovery_test database on port 55439');
    vi.stubEnv('JWT_ACCESS_SECRET', secret);
    prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    const location = await prisma.location.create({ data: { name: 'Recovery test location' } });
    const college = await prisma.college.create({ data: { name: 'Recovery test college', locationId: location.id } });
    collegeId = college.id;
    const app = express();
    app.use(express.json());
    app.use('/admin/auth', createAdminPasswordRecoveryRouter(prisma, notifications, secret, 'COLLEGE_ADMIN', 0, true));
    app.use('/super-admin/auth', createAdminPasswordRecoveryRouter(prisma, notifications, secret, 'SUPER_ADMIN', 0, true));
    app.use('/disabled/auth', createAdminPasswordRecoveryRouter(prisma, notifications, secret, 'SUPER_ADMIN', 0));
    app.use('/admin', createAdminRouter(prisma, notifications));
    app.use('/super-admin', createSuperAdminRouter(prisma));
    app.use((_error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(500).json({ success: false }));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start');
    base = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    emails.length = 0;
    failDelivery = false;
    await prisma.adminRecoveryRateLimit.deleteMany();
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (prisma) await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function createUser(role: 'SUPER_ADMIN' | 'COLLEGE_ADMIN', active = true) {
    const id = String(++sequence).padStart(4, '0');
    return prisma.user.create({ data: {
      adminId: `TEST-${runId.toUpperCase()}-${id}`, email: `test-${runId}-${id}@example.test`,
      passwordHash: await bcrypt.hash(oldPassword, 4), isActive: active,
      roles: { create: { role } },
      ...(role === 'COLLEGE_ADMIN' ? { adminScopes: { create: { collegeId } } } : {})
    } });
  }

  async function post(role: 'admin' | 'super-admin', path: string, body: object) {
    const response = await fetch(`${base}/${role}/auth/forgot-password${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() as { success: boolean; data?: { challengeId?: string; resetToken?: string }; message?: string } };
  }

  async function request(role: 'admin' | 'super-admin', identifier: string) {
    return post(role, '', { identifier });
  }
  function lastOtp() {
    const otp = emails.at(-1)?.text.match(/\b\d{6}\b/)?.[0];
    if (!otp) throw new Error('No mocked recovery code was sent');
    return otp;
  }
  async function verify(role: 'admin' | 'super-admin', challengeId: string, otp: string) {
    return post(role, '/verify', { challengeId, otp });
  }

  it.each([
    ['COLLEGE_ADMIN', 'admin'],
    ['SUPER_ADMIN', 'super-admin']
  ] as const)('resets %s once and revokes existing sessions', async (dbRole, role) => {
    const user = await createUser(dbRole);
    const oldToken = jwt.sign({ userId: user.id, adminId: user.adminId, role: dbRole }, secret, { expiresIn: '8h' });
    const versionedToken = jwt.sign({ userId: user.id, adminId: user.adminId, role: dbRole, credentialVersion: adminCredentialVersion(secret, user.passwordHash) }, secret, { expiresIn: '8h' });
    const headers = { Authorization: `Bearer ${oldToken}` };
    expect((await fetch(`${base}/${role}/session`, { headers })).status).toBe(200);
    const issued = await request(role, user.email.toUpperCase());
    expect(issued.status).toBe(202);
    expect(emails[0]?.to).toBe(user.email);
    const challenge = issued.body.data!.challengeId!;
    const otp = lastOtp();
    const verifications = await Promise.all([verify(role, challenge, otp), verify(role, challenge, otp)]);
    expect(verifications.map(item => item.status).sort()).toEqual([200, 400]);
    const token = verifications.find(item => item.status === 200)!.body.data!.resetToken!;
    const resets = await Promise.all([
      post(role, '/reset', { resetToken: token, newPassword }),
      post(role, '/reset', { resetToken: token, newPassword })
    ]);
    expect(resets.map(item => item.status).sort()).toEqual([200, 400]);
    expect((await fetch(`${base}/${role}/session`, { headers })).status).toBe(403);
    expect((await fetch(`${base}/${role}/session`, { headers: { Authorization: `Bearer ${versionedToken}` } })).status).toBe(403);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await bcrypt.compare(newPassword, updated.passwordHash)).toBe(true);
    const recoveryAudit = await prisma.auditLog.findMany({ where: { entity: 'User', entityId: user.id, action: { in: ['ADMIN_PASSWORD_RESET_REQUESTED', 'ADMIN_PASSWORD_RESET_COMPLETED'] } } });
    expect(recoveryAudit).toHaveLength(2);
    expect(recoveryAudit.every(entry => entry.userId === null)).toBe(true);
    const login = await fetch(`${base}/${role}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: user.adminId, password: newPassword })
    });
    expect(login.status).toBe(200);
    const loginBody = await login.json() as { data: { accessToken: string } };
    const newToken = loginBody.data.accessToken;
    expect((await fetch(`${base}/${role}/session`, { headers: { Authorization: `Bearer ${newToken}` } })).status).toBe(200);
    expect(notifications.sendSms).not.toHaveBeenCalled();
  });

  it('keeps recovery disabled until explicitly enabled', async () => {
    const response = await fetch(`${base}/disabled/auth/forgot-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'TEST-0001' })
    });
    expect(response.status).toBe(503);
    expect(emails).toHaveLength(0);
  });

  it('returns the same response shape for unknown, inactive, wrong-role and delivery-failed accounts', async () => {
    const inactive = await createUser('SUPER_ADMIN', false);
    const college = await createUser('COLLEGE_ADMIN');
    const failing = await createUser('SUPER_ADMIN');
    const unknownResult = await request('super-admin', 'UNKNOWN-001');
    const inactiveResult = await request('super-admin', inactive.adminId!);
    const wrongRoleResult = await request('super-admin', college.adminId!);
    failDelivery = true;
    const failedResult = await request('super-admin', failing.adminId!);
    for (const result of [unknownResult, inactiveResult, wrongRoleResult, failedResult]) {
      expect(result.status).toBe(202);
      expect(result.body).toEqual({ success: true, data: { challengeId: expect.stringMatching(/^[\w-]{43}$/) }, message: unknownResult.body.message });
      expect((await verify('super-admin', result.body.data!.challengeId!, '123456')).status).toBe(400);
    }
    expect(emails).toHaveLength(0);
  });

  it('limits attempts, expiry, resend and cross-role use', async () => {
    const user = await createUser('COLLEGE_ADMIN');
    const first = await request('admin', user.adminId!);
    const otp = lastOtp();
    const challenge = first.body.data!.challengeId!;
    expect((await verify('super-admin', challenge, otp)).status).toBe(400);
    for (let i = 0; i < 5; i++) expect((await verify('admin', challenge, otp === '000000' ? '000001' : '000000')).status).toBe(400);
    expect((await verify('admin', challenge, otp)).status).toBe(400);
    const second = await request('admin', user.email);
    expect(second.status).toBe(202);
    expect(emails).toHaveLength(1);
    expect((await verify('admin', second.body.data!.challengeId!, otp)).status).toBe(400);

    await prisma.adminRecoveryRateLimit.deleteMany();
    const third = await request('admin', user.adminId!);
    const thirdOtp = lastOtp();
    await prisma.adminPasswordResetChallenge.update({ where: { id: third.body.data!.challengeId! }, data: { expiresAt: new Date(0) } });
    expect((await verify('admin', third.body.data!.challengeId!, thirdOtp)).status).toBe(400);
  });

  it('rejects reset after account status, email or token expiry changes', async () => {
    const user = await createUser('SUPER_ADMIN');
    const issued = await request('super-admin', user.adminId!);
    const verified = await verify('super-admin', issued.body.data!.challengeId!, lastOtp());
    const token = verified.body.data!.resetToken!;
    await prisma.user.update({ where: { id: user.id }, data: { accountStatus: 'BLOCKED' } });
    expect((await post('super-admin', '/reset', { resetToken: token, newPassword })).status).toBe(400);
    await prisma.user.update({ where: { id: user.id }, data: { accountStatus: 'ACTIVE', email: `changed-${runId}@example.test` } });
    expect((await post('super-admin', '/reset', { resetToken: token, newPassword })).status).toBe(400);
    await prisma.user.update({ where: { id: user.id }, data: { email: user.email } });
    await prisma.adminPasswordResetChallenge.update({ where: { id: issued.body.data!.challengeId! }, data: { resetTokenExpiresAt: new Date(0) } });
    expect((await post('super-admin', '/reset', { resetToken: token, newPassword })).status).toBe(400);
  });

  it('checks status again before verifying and never reveals codes in stored audit data', async () => {
    const user = await createUser('COLLEGE_ADMIN');
    const issued = await request('admin', user.adminId!);
    const otp = lastOtp();
    await prisma.user.update({ where: { id: user.id }, data: { accountStatus: 'HOLD' } });
    expect((await verify('admin', issued.body.data!.challengeId!, otp)).status).toBe(400);
    const audit = await prisma.auditLog.findMany({ where: { entity: 'User', entityId: user.id } });
    expect(JSON.stringify(audit)).not.toContain(otp);
  });
});
