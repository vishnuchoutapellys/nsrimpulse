import { describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createSuperAdminRouter } from './adminRoutes.js';
import { auditReportQuerySchema, getAuditReport } from './auditReports.js';

const databaseUrl = process.env.AUDIT_TEST_DATABASE_URL;
const enabled = Boolean(databaseUrl && process.env.AUDIT_TEST_ISOLATED === '1');

describe.skipIf(!enabled)('audit reporting against isolated PostgreSQL', () => {
  it('joins financial subjects and applies filters before pagination', async () => {
    const url = new URL(databaseUrl!);
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/nsr_audit_test') {
      throw new Error('Audit integration tests require the isolated local nsr_audit_test database');
    }
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    try {
      const location = await prisma.location.create({ data: { name: 'Test location' } });
      const college = await prisma.college.create({ data: { name: 'Test college', locationId: location.id } });
      const branch = await prisma.branch.create({ data: { name: 'Test branch', collegeId: college.id } });
      const course = await prisma.course.create({ data: { name: 'Test course' } });
      const student = await prisma.student.create({ data: {
        studentUid: '5540463', name: 'Test student', mobile: '9000000000',
        admissionYear: 2026, academicYear: '2026-2027',
        collegeId: college.id, branchId: branch.id, courseId: course.id
      } });
      const user = await prisma.user.create({ data: {
        adminId: 'ADMIN-0001', email: 'audit-test@example.test', passwordHash: 'test-only'
      } });
      const payment = await prisma.payment.create({ data: {
        studentId: student.id, amount: 1000, mode: 'CASH', status: 'SUCCESS'
      } });
      const withdrawal = await prisma.pocketMoneyWithdrawal.create({ data: {
        studentId: student.id, requestedAmount: 50, remark: 'Test'
      } });
      const assignment = await prisma.feeAssignment.create({ data: { studentId: student.id, originalAmount: 1000 } });
      const discount = await prisma.discount.create({ data: { name: 'Test', type: 'FIXED', value: 100 } });
      const studentDiscount = await prisma.studentDiscount.create({ data: {
        feeAssignmentId: assignment.id, discountId: discount.id, amount: 100, approvedBy: 'Test'
      } });
      await prisma.auditLog.createMany({ data: [
        { userId: user.id, action: 'OFFLINE_PAYMENT_RECORDED', entity: 'Payment', entityId: payment.id,
          createdAt: new Date('2026-12-01T10:00:00Z'), newData: { amount: 1000, mode: 'CASH' } },
        { action: 'STUDENT_PAYMENT_RECORDED', entity: 'Payment', entityId: payment.id,
          createdAt: new Date('2026-12-02T10:00:00Z'), newData: { studentUid: '5540463', actorStudentUid: '5540463', amount: 1000 } },
        { action: 'POCKET_MONEY_WITHDRAWAL_REQUESTED', entity: 'PocketMoneyWithdrawal', entityId: withdrawal.id,
          createdAt: new Date('2026-12-03T10:00:00Z'), newData: { requestedAmount: 50 } },
        { userId: user.id, action: 'STUDENT_DISCOUNT_ASSIGNED', entity: 'StudentDiscount', entityId: studentDiscount.id,
          createdAt: new Date('2026-12-04T10:00:00Z'), newData: { amount: 100 } },
        { userId: user.id, action: 'SUPER_ADMIN_LOGIN', entity: 'User', entityId: user.id,
          createdAt: new Date('2026-12-05T10:00:00Z') }
      ] });

      const studentReport = await getAuditReport(prisma, auditReportQuerySchema.parse({
        studentUid: '5540463', collegeId: college.id, branchId: branch.id, page: 1, pageSize: 2
      }));
      expect(studentReport.pagination).toEqual({ page: 1, pageSize: 2, totalItems: 4, totalPages: 2 });
      expect(studentReport.records.map(item => item.action)).toEqual([
        'STUDENT_DISCOUNT_ASSIGNED', 'POCKET_MONEY_WITHDRAWAL_REQUESTED'
      ]);
      expect(studentReport.records[1]?.actor).toBeNull();
      expect(studentReport.records[0]?.student?.studentUid).toBe('5540463');
      const studentPayment = await getAuditReport(prisma, auditReportQuerySchema.parse({
        studentUid: '5540463', from: '2026-12-02', to: '2026-12-02'
      }));
      expect(studentPayment.records).toHaveLength(1);
      expect(studentPayment.records[0]?.actor).toEqual({ type: 'STUDENT', id: '5540463' });
      const adminReport = await getAuditReport(prisma, auditReportQuerySchema.parse({
        adminId: 'admin-0001', action: 'offline_payment_recorded'
      }));
      expect(adminReport.records).toHaveLength(1);
      expect(adminReport.records[0]).toMatchObject({
        actor: { type: 'ADMIN', id: 'ADMIN-0001' },
        student: { studentUid: '5540463' },
        collegeName: 'Test college',
        branchName: 'Test branch',
        details: { amount: '1000', mode: 'CASH' }
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('rolls back a master fee update when its audit write fails', async () => {
    const url = new URL(databaseUrl!);
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/nsr_audit_test') {
      throw new Error('Audit integration tests require the isolated local nsr_audit_test database');
    }
    vi.stubEnv('JWT_ACCESS_SECRET', 'isolated-audit-test-secret');
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
    const app = express();
    app.use(express.json());
    app.use('/api/v1/super-admin', createSuperAdminRouter(prisma));
    app.use((_error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(500).json({ success: false }));
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const course = await prisma.course.create({ data: { name: 'Atomic test course' } });
      const user = await prisma.user.create({ data: {
        adminId: 'SUPER-TEST', email: 'super-audit-test@example.test', passwordHash: 'test-only',
        roles: { create: { role: 'SUPER_ADMIN' } }
      } });
      await prisma.$executeRaw`CREATE FUNCTION audit_test_reject_fee() RETURNS trigger AS $body$ BEGIN RAISE EXCEPTION 'test audit failure'; END; $body$ LANGUAGE plpgsql`;
      await prisma.$executeRaw`CREATE TRIGGER audit_test_reject_fee BEFORE INSERT ON "AuditLog" FOR EACH ROW WHEN (NEW.action = 'MASTER_FEE_UPDATED') EXECUTE FUNCTION audit_test_reject_fee()`;
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Test server did not start');
      const token = jwt.sign({ userId: user.id, adminId: user.adminId, role: 'SUPER_ADMIN' }, 'isolated-audit-test-secret');
      const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/super-admin/fee-structures`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course.id, academicYear: '2026-2027', totalAmount: 1000 })
      });
      expect(response.status).toBe(500);
      expect(await prisma.feeStructure.count({ where: { courseId: course.id } })).toBe(0);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await prisma.$disconnect();
      vi.unstubAllEnvs();
    }
  });
});
