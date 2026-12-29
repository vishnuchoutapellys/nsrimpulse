import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma, PrismaClient } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createAdminRouter, createSuperAdminRouter } from './adminRoutes.js';
import { auditReportQuerySchema, getAuditReport } from './auditReports.js';

const secret = 'audit-test-secret';
const row = {
  id: 'audit-1',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  action: 'OFFLINE_PAYMENT_RECORDED',
  entity: 'Payment',
  actorId: 'ADMIN-0001',
  actorStudentUid: null,
  studentUid: '5540463',
  studentName: 'Student',
  collegeName: 'College',
  branchName: 'Branch',
  amount: '1000',
  requestedAmount: null,
  approvedAmount: null,
  totalFee: null,
  totalAmount: null,
  previousCourseFee: null,
  courseFee: null,
  mode: 'CASH',
  transactionNumber: 'TX-1',
  receiptNumber: 'RC-1'
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('audit reports', () => {
  it('validates filters, inclusive dates and pagination', () => {
    expect(auditReportQuerySchema.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(false);
    expect(auditReportQuerySchema.safeParse({ studentUid: 'invalid' }).success).toBe(false);
    expect(auditReportQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(auditReportQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
  });

  describe('admin session restoration', () => {
    it('validates roles and current account status and loads Super Admin context without concurrent queries', async () => {
      vi.stubEnv('JWT_ACCESS_SECRET', secret);
      const prisma = new PrismaClient();
      const auth = vi.spyOn(prisma.user, 'findFirst');
      vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
      let activeQueries = 0;
      let maxActiveQueries = 0;
      const query = async <T>(result: T): Promise<T> => {
        activeQueries += 1;
        maxActiveQueries = Math.max(maxActiveQueries, activeQueries);
        await new Promise(resolve => setTimeout(resolve, 5));
        activeQueries -= 1;
        return result;
      };
      vi.spyOn(prisma.user, 'findUnique').mockImplementation(() => query({ id: 'super-1', adminId: 'SUPER-001', email: 'admin@example.com' }) as never);
      vi.spyOn(prisma.college, 'findMany').mockImplementation(() => query([]) as never);
      vi.spyOn(prisma.location, 'findMany').mockImplementation(() => query([]) as never);
      vi.spyOn(prisma.course, 'findMany').mockImplementation(() => query([]) as never);
      vi.spyOn(prisma.user, 'findMany').mockImplementation(() => query([]) as never);

      const app = express();
      const notifications = { sendEmail: async () => {}, sendSms: async () => {} };
      app.use('/super-admin', createSuperAdminRouter(prisma));
      app.use('/admin', createAdminRouter(prisma, notifications));
      const server = app.listen(0, '127.0.0.1');
      try {
        await new Promise<void>(resolve => server.once('listening', resolve));
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('Test server did not start');
        const base = `http://127.0.0.1:${address.port}`;
        const superToken = jwt.sign({ userId: 'super-1', adminId: 'SUPER-001', role: 'SUPER_ADMIN' }, secret);
        const adminToken = jwt.sign({ userId: 'admin-1', adminId: 'ADMIN-0001', role: 'COLLEGE_ADMIN' }, secret);
        const headers = (token: string) => ({ Authorization: `Bearer ${token}` });
        expect((await fetch(`${base}/super-admin/session`)).status).toBe(401);
        expect((await fetch(`${base}/super-admin/session`, { headers: headers(adminToken) })).status).toBe(403);
        const expiredToken = jwt.sign({ userId: 'super-1', adminId: 'SUPER-001', role: 'SUPER_ADMIN' }, secret, { expiresIn: -1 });
        expect((await fetch(`${base}/super-admin/session`, { headers: headers(expiredToken) })).status).toBe(401);
        auth.mockResolvedValueOnce({ id: 'super-1' } as never);
        const superSession = await fetch(`${base}/super-admin/session`, { headers: headers(superToken) });
        expect(await superSession.json()).toMatchObject({ success: true, data: { adminId: 'SUPER-001' } });
        auth.mockResolvedValueOnce({ id: 'super-1' } as never);
        expect((await fetch(`${base}/super-admin/context`, { headers: headers(superToken) })).status).toBe(200);
        expect(maxActiveQueries).toBe(1);
        expect((await fetch(`${base}/admin/session`, { headers: headers(superToken) })).status).toBe(403);
        auth.mockResolvedValueOnce({ accountStatus: 'ACTIVE', isActive: true, adminScopes: [{ collegeId: 'college-1' }] } as never);
        const adminSession = await fetch(`${base}/admin/session`, { headers: headers(adminToken) });
        expect(await adminSession.json()).toMatchObject({ success: true, data: { adminId: 'ADMIN-0001' } });
        auth.mockResolvedValueOnce({ accountStatus: 'BLOCKED', isActive: false, adminScopes: [{ collegeId: 'college-1' }] } as never);
        expect((await fetch(`${base}/admin/session`, { headers: headers(adminToken) })).status).toBe(403);
        auth.mockResolvedValueOnce({ accountStatus: 'ACTIVE', isActive: true, adminScopes: [] } as never);
        expect((await fetch(`${base}/admin/session`, { headers: headers(adminToken) })).status).toBe(403);
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        await prisma.$disconnect();
      }
    });
  });

  it('parameterizes filters and returns only safe financial details', async () => {
    const prisma = new PrismaClient();
    const querySpy = vi.spyOn(prisma, '$queryRaw');
    vi.spyOn(prisma, '$transaction').mockResolvedValueOnce([[row], [{ total: 26n }]] as never);
    const query = auditReportQuerySchema.parse({
      studentUid: '5540463', adminId: 'admin-0001', collegeId: 'college-1',
      branchId: 'branch-1', from: '2026-12-01', to: '2026-12-02',
      action: 'offline_payment_recorded', page: '2', pageSize: '25'
    });
    const result = await getAuditReport(prisma, query);
    const sql = querySpy.mock.calls[0]![0] as Prisma.Sql;
    expect(sql.values).toContain('5540463');
    expect(sql.values).toContain('ADMIN-0001');
    expect(sql.values).toContain('college-1');
    expect(sql.values).toContain('branch-1');
    expect(sql.values).toContain('OFFLINE_PAYMENT_RECORDED');
    expect(sql.values).toContainEqual(new Date('2026-12-03T00:00:00Z'));
    expect(sql.values.slice(-2)).toEqual([25, 25]);
    expect(result.pagination).toEqual({ page: 2, pageSize: 25, totalItems: 26, totalPages: 2 });
    expect(result.records[0]).toMatchObject({
      actor: { type: 'ADMIN', id: 'ADMIN-0001' },
      student: { studentUid: '5540463' },
      details: { amount: '1000', mode: 'CASH', transactionNumber: 'TX-1' }
    });
    expect(result.records[0]).not.toHaveProperty('newData');
    await prisma.$disconnect();
  });

  it('distinguishes explicit student actors from historical unknown actors', async () => {
    const prisma = new PrismaClient();
    vi.spyOn(prisma, '$transaction').mockResolvedValueOnce([[
      { ...row, actorId: null, action: 'STUDENT_PAYMENT_RECORDED', actorStudentUid: '5540463' },
      { ...row, id: 'audit-2', actorId: null, action: 'STUDENT_PAYMENT_RECORDED', actorStudentUid: null },
      { ...row, id: 'audit-3', actorId: null, action: 'STUDENT_PAYMENT_RECORDED', actorStudentUid: '5540464' }
    ], [{ total: 3n }]] as never);
    const result = await getAuditReport(prisma, auditReportQuerySchema.parse({}));
    expect(result.records.map(record => record.actor)).toEqual([
      { type: 'STUDENT', id: '5540463' }, null, null
    ]);
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and non-super-admin requests', async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', secret);
    const prisma = new PrismaClient();
    const auth = vi.spyOn(prisma.user, 'findFirst').mockResolvedValue({ id: 'super-1' } as never);
    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
    const app = express();
    app.use('/api/v1/super-admin', createSuperAdminRouter(prisma));
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Test server did not start');
      const url = `http://127.0.0.1:${address.port}/api/v1/super-admin/audit-logs`;
      expect((await fetch(url)).status).toBe(401);
      const adminToken = jwt.sign({ userId: 'admin-1', adminId: 'ADMIN-0001', role: 'COLLEGE_ADMIN' }, secret);
      expect((await fetch(url, { headers: { Authorization: `Bearer ${adminToken}` } })).status).toBe(403);
      expect(auth).not.toHaveBeenCalled();
      const superToken = jwt.sign({ userId: 'super-1', adminId: 'SUPER-001', role: 'SUPER_ADMIN' }, secret);
      expect((await fetch(`${url}?page=0`, { headers: { Authorization: `Bearer ${superToken}` } })).status).toBe(400);
      expect(auth).toHaveBeenCalledOnce();
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await prisma.$disconnect();
    }
  });
});
