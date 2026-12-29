import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createStudentAuthRouter } from './studentAuthRoutes.js';
import { issueStudentAccessToken } from './studentAuth.js';

afterEach(() => vi.restoreAllMocks());

describe('student session validation', () => {
  it('validates the signed student identity and current account status', async () => {
    const secret = 'student-session-test';
    const prisma = new PrismaClient();
    const findStudent = vi.spyOn(prisma.student, 'findUnique');
    const notifications = { sendEmail: async () => {}, sendSms: async () => {} };
    const app = express();
    app.use('/api/v1/auth', createStudentAuthRouter(prisma, notifications, secret));
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Test server did not start');
      const url = `http://127.0.0.1:${address.port}/api/v1/auth/session`;
      expect((await fetch(url)).status).toBe(401);
      const admin = jwt.sign({ role: 'COLLEGE_ADMIN', studentUid: '5540463' }, secret, { expiresIn: '1h' });
      expect((await fetch(url, { headers: { Authorization: `Bearer ${admin}` } })).status).toBe(401);
      expect(findStudent).not.toHaveBeenCalled();
      const token = issueStudentAccessToken('5540463', secret);
      const headers = { Authorization: `Bearer ${token}` };
      findStudent.mockResolvedValueOnce({ studentUid: '5540463', status: 'ACTIVE', account: { mustChangePassword: false } } as never);
      const valid = await fetch(url, { headers });
      expect(valid.status).toBe(200);
      expect(await valid.json()).toMatchObject({ success: true, data: { studentUid: '5540463' } });
      findStudent.mockResolvedValueOnce({ studentUid: '5540463', status: 'DISCONTINUED', account: { mustChangePassword: false } } as never);
      expect((await fetch(url, { headers })).status).toBe(403);
      findStudent.mockResolvedValueOnce({ studentUid: '5540463', status: 'ACTIVE', account: { mustChangePassword: true } } as never);
      expect((await fetch(url, { headers })).status).toBe(403);
      findStudent.mockResolvedValueOnce(null);
      expect((await fetch(url, { headers })).status).toBe(403);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await prisma.$disconnect();
    }
  });
});
