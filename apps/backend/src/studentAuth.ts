import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { isValidScholarNumber } from './scholarNumber.js';

export type StudentClaims = {
  studentUid: string;
  role: 'STUDENT';
};

export const studentIdPattern = /^\d{7}$/;
export const studentIdSchema = z.string().trim().refine(isValidScholarNumber, 'Invalid Scholar Number');

const studentClaimsSchema = z.object({
  studentUid: studentIdSchema,
  role: z.literal('STUDENT')
});

export function issueStudentAccessToken(
  studentUid: string,
  secret: string
) {
  const claims: StudentClaims = {
    studentUid,
    role: 'STUDENT'
  };

  return jwt.sign(claims, secret, { expiresIn: '15m' });
}

export function verifyStudentAccessToken(
  token: string,
  secret: string
): StudentClaims | null {
  try {
    const verifiedPayload: unknown = jwt.verify(token, secret);
    const claims = studentClaimsSchema.safeParse(verifiedPayload);

    if (!claims.success) return null;
    const { studentUid, role } = claims.data;
    if (!studentUid || role !== 'STUDENT') return null;
    return { studentUid, role };
  } catch {
    return null;
  }
}

export function studentCanAccessRecord(
  claims: StudentClaims | undefined,
  studentUid: string
) {
  return claims?.studentUid === studentUid;
}
