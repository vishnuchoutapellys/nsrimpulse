import { AdminAccountStatus, Prisma, PrismaClient, RoleName } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { provisionAdminSchema } from './adminRoutes.js';
import { adminCredentialVersion } from './adminSession.js';
import type { NotificationService } from './notifications.js';

type AdminRole = 'COLLEGE_ADMIN' | 'SUPER_ADMIN';
const identifierSchema = z.string().trim().min(1).max(254);
const requestSchema = z.object({ identifier: identifierSchema });
const verifySchema = z.object({ challengeId: z.string().length(43), otp: z.string().regex(/^\d{6}$/) });
const resetSchema = z.object({ resetToken: z.string().length(43), newPassword: provisionAdminSchema.shape.password });
const minute = 60_000;

function hash(secret: string, purpose: string, value: string) {
  return createHmac('sha256', secret).update(`${purpose}:${value}`).digest('hex');
}

function eligible(user: {
  isActive: boolean;
  accountStatus: AdminAccountStatus;
  roles: Array<{ role: RoleName }>;
  adminScopes: Array<{ collegeId: string }>;
}, role: AdminRole) {
  return user.isActive && user.accountStatus === 'ACTIVE' &&
    user.roles.some(item => item.role === role) &&
    (role !== 'COLLEGE_ADMIN' || new Set(user.adminScopes.map(scope => scope.collegeId)).size === 1);
}

async function rateLimit(prisma: PrismaClient, key: string, limit: number, windowMs: number) {
  const expiresAt = new Date(Date.now() + windowMs);
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "AdminRecoveryRateLimit" ("key", "count", "expiresAt")
    VALUES (${key}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "AdminRecoveryRateLimit"."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE "AdminRecoveryRateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "AdminRecoveryRateLimit"."expiresAt" <= CURRENT_TIMESTAMP THEN EXCLUDED."expiresAt" ELSE "AdminRecoveryRateLimit"."expiresAt" END
    RETURNING "count"`;
  return rows[0]!.count <= limit;
}

async function pruneExpired(prisma: PrismaClient) {
  await prisma.$executeRaw`
    DELETE FROM "AdminRecoveryRateLimit" WHERE "key" IN (
      SELECT "key" FROM "AdminRecoveryRateLimit" WHERE "expiresAt" < CURRENT_TIMESTAMP LIMIT 200
    )`;
  await prisma.$executeRaw`
    DELETE FROM "AdminPasswordResetChallenge" WHERE "id" IN (
      SELECT "id" FROM "AdminPasswordResetChallenge"
      WHERE "expiresAt" < CURRENT_TIMESTAMP AND ("resetTokenExpiresAt" IS NULL OR "resetTokenExpiresAt" < CURRENT_TIMESTAMP)
      LIMIT 200
    )`;
}

function clientAddress(req: import('express').Request) {
  // Vercel replaces this header at its edge; never trust it on other deployments.
  return process.env.VERCEL === '1' ? req.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown' : req.ip || 'unknown';
}

export function createAdminPasswordRecoveryRouter(
  prisma: PrismaClient,
  notifications: NotificationService,
  secret: string,
  role: AdminRole,
  minimumResponseMs = 12_000,
  enabled = false
) {
  const router = Router();
  const key = (kind: string, value: string) => hash(secret, `admin-recovery:${kind}`, value);
  const invalid = { success: false, error: { code: 'INVALID_RECOVERY', message: 'The code or recovery session is invalid or expired. Please try again or request a new code.' } };

  router.use('/forgot-password', (_req, res, next) => {
    if (!enabled) return res.status(503).json({ success: false, error: { code: 'RECOVERY_UNAVAILABLE', message: 'Admin password recovery is not available. Please contact your administrator.' } });
    return next();
  });

  router.post('/forgot-password', async (req, res, next) => {
    const started = Date.now();
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Enter your Admin ID or registered email.' } });
    try {
      if (randomInt(100) === 0) await pruneExpired(prisma);
      const identifier = parsed.data.identifier.toLowerCase();
      const address = clientAddress(req);
      const ipAllowed = await rateLimit(prisma, key('request-ip', address), 30, 60 * minute);
      const identifierAllowed = ipAllowed && await rateLimit(prisma, key('request-identifier', identifier), 5, 60 * minute);
      const user = identifierAllowed ? await prisma.user.findFirst({
        where: identifier.includes('@') ? { email: identifier } : { adminId: identifier.toUpperCase() },
        include: { roles: true, adminScopes: { select: { collegeId: true } } }
      }) : null;
      const userAllowed = user ? await rateLimit(prisma, key('request-user', user.id), 5, 60 * minute) : false;
      const resendAllowed = user ? await rateLimit(prisma, key('request-resend', user.id), 1, minute) : false;
      const canSend = Boolean(ipAllowed && identifierAllowed && userAllowed && resendAllowed && user && eligible(user, role));
      const challengeId = randomBytes(32).toString('base64url');
      const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
      if (canSend && user) {
        await prisma.adminPasswordResetChallenge.create({ data: {
          id: challengeId, role, userId: user.id, email: user.email,
          credentialVersion: adminCredentialVersion(secret, user.passwordHash),
          otpHash: hash(secret, `admin-otp:${challengeId}`, otp),
          expiresAt: new Date(Date.now() + 10 * minute)
        } });
        let delivered = false;
        try {
          await notifications.sendEmail(user.email, 'NSR Impulse admin password reset code', `Your verification code is ${otp}. It expires in 10 minutes. Do not share this code.`);
          delivered = true;
        } catch {
          console.error('Admin password recovery email delivery failed');
          await prisma.adminPasswordResetChallenge.updateMany({ where: { id: challengeId, verifiedAt: null }, data: { otpHash: null } });
        }
        if (delivered) {
          await prisma.auditLog.create({ data: { action: 'ADMIN_PASSWORD_RESET_REQUESTED', entity: 'User', entityId: user.id, ipAddress: address } });
        }
      }
      const remaining = minimumResponseMs - (Date.now() - started);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      return res.status(202).json({ success: true, data: { challengeId }, message: 'If the account is eligible, a code will be sent to its registered email. Please check your inbox.' });
    } catch (error) { return next(error); }
  });

  router.post('/forgot-password/verify', async (req, res, next) => {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(invalid);
    try {
      const allowed = await rateLimit(prisma, key('verify-ip', clientAddress(req)), 100, 60 * minute);
      if (!allowed) return res.status(400).json(invalid);
      const token = randomBytes(32).toString('base64url');
      const result = await prisma.$transaction(async tx => {
        const challenge = await tx.adminPasswordResetChallenge.findUnique({ where: { id: parsed.data.challengeId } });
        if (!challenge || challenge.role !== role || !challenge.userId) return false;
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${challenge.userId} FOR UPDATE`;
        const user = await tx.user.findUnique({ where: { id: challenge.userId }, include: { roles: true, adminScopes: { select: { collegeId: true } } } });
        if (!user || !eligible(user, role) || user.email !== challenge.email || adminCredentialVersion(secret, user.passwordHash) !== challenge.credentialVersion) return false;
        const now = new Date();
        const valid = await tx.adminPasswordResetChallenge.updateMany({
          where: { id: challenge.id, role, consumedAt: null, verifiedAt: null, attemptsRemaining: { gt: 0 }, expiresAt: { gt: now }, otpHash: hash(secret, `admin-otp:${challenge.id}`, parsed.data.otp) },
          data: { verifiedAt: now, otpHash: null, resetTokenHash: hash(secret, 'admin-reset', token), resetTokenExpiresAt: new Date(now.getTime() + 10 * minute) }
        });
        if (valid.count === 1) return true;
        await tx.adminPasswordResetChallenge.updateMany({
          where: { id: challenge.id, role, consumedAt: null, verifiedAt: null, attemptsRemaining: { gt: 0 }, expiresAt: { gt: now } },
          data: { attemptsRemaining: { decrement: 1 } }
        });
        return false;
      });
      if (!result) return res.status(400).json(invalid);
      return res.json({ success: true, data: { resetToken: token }, message: 'Code verified. Choose a new password.' });
    } catch (error) { return next(error); }
  });

  router.post('/forgot-password/reset', async (req, res, next) => {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Enter a valid recovery session and a password of 8–128 characters with uppercase, lowercase, a number and a special character.' } });
    try {
      const allowed = await rateLimit(prisma, key('reset-ip', clientAddress(req)), 100, 60 * minute);
      if (!allowed) return res.status(400).json(invalid);
      const tokenHash = hash(secret, 'admin-reset', parsed.data.resetToken);
      const initial = await prisma.adminPasswordResetChallenge.findUnique({ where: { resetTokenHash: tokenHash } });
      if (!initial?.userId || initial.role !== role) return res.status(400).json(invalid);
      const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
      const result = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${initial.userId} FOR UPDATE`;
        const user = await tx.user.findUnique({ where: { id: initial.userId! }, include: { roles: true, adminScopes: { select: { collegeId: true } } } });
        if (!user || !eligible(user, role) || user.email !== initial.email || adminCredentialVersion(secret, user.passwordHash) !== initial.credentialVersion) return false;
        const now = new Date();
        const used = await tx.adminPasswordResetChallenge.updateMany({
          where: { id: initial.id, role, resetTokenHash: tokenHash, consumedAt: null, verifiedAt: { not: null }, resetTokenExpiresAt: { gt: now } },
          data: { consumedAt: now, resetTokenHash: null }
        });
        if (used.count !== 1) return false;
        await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
        await tx.adminPasswordResetChallenge.updateMany({ where: { userId: user.id, consumedAt: null }, data: { consumedAt: now, otpHash: null, resetTokenHash: null } });
        await tx.auditLog.create({ data: { action: 'ADMIN_PASSWORD_RESET_COMPLETED', entity: 'User', entityId: user.id, ipAddress: clientAddress(req) } });
        return true;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
      if (!result) return res.status(400).json(invalid);
      return res.json({ success: true, message: 'Password reset successfully. Sign in with your new password.' });
    } catch (error) { return next(error); }
  });
  return router;
}
