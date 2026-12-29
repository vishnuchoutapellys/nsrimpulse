import { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { studentIdSchema } from './studentAuth.js';

const optionalFilter = (schema: z.ZodString) => z.preprocess(
  (value) => value === '' ? undefined : value,
  schema.optional()
);

export const auditReportQuerySchema = z.object({
  studentUid: z.preprocess((value) => value === '' ? undefined : value, studentIdSchema.optional()),
  adminId: optionalFilter(z.string().trim().min(1).max(40)),
  collegeId: optionalFilter(z.string().trim().min(1).max(100)),
  branchId: optionalFilter(z.string().trim().min(1).max(100)),
  from: optionalFilter(z.string().date()),
  to: optionalFilter(z.string().date()),
  action: optionalFilter(z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_]+$/)),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25)
}).superRefine((query, context) => {
  if (query.from && query.to && query.from > query.to) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'End date must be on or after the start date' });
  }
});

type AuditReportQuery = z.infer<typeof auditReportQuerySchema>;

type AuditRow = {
  id: string;
  createdAt: Date;
  action: string;
  entity: string;
  actorId: string | null;
  actorStudentUid: string | null;
  studentUid: string | null;
  studentName: string | null;
  collegeName: string | null;
  branchName: string | null;
  amount: string | null;
  requestedAmount: string | null;
  approvedAmount: string | null;
  totalFee: string | null;
  totalAmount: string | null;
  previousCourseFee: string | null;
  courseFee: string | null;
  mode: string | null;
  transactionNumber: string | null;
  receiptNumber: string | null;
};

const joins = Prisma.sql`
  FROM "AuditLog" a
  LEFT JOIN "User" actor ON actor.id = a."userId"
  LEFT JOIN "Payment" payment ON a.entity = 'Payment' AND payment.id = a."entityId"
  LEFT JOIN "PocketMoneyWithdrawal" withdrawal ON a.entity = 'PocketMoneyWithdrawal' AND withdrawal.id = a."entityId"
  LEFT JOIN "StudentAccount" account ON a.entity = 'StudentAccount' AND account.id = a."entityId"
  LEFT JOIN "StudentDiscount" discount ON a.entity = 'StudentDiscount' AND discount.id = a."entityId"
  LEFT JOIN "FeeAssignment" assignment ON assignment.id = discount."feeAssignmentId"
  LEFT JOIN "Student" student ON student.id = COALESCE(
    CASE WHEN a.entity = 'Student' THEN a."entityId" END,
    payment."studentId", withdrawal."studentId", account."studentId", assignment."studentId"
  )
  LEFT JOIN "College" college ON college.id = COALESCE(student."collegeId", a."newData"->>'collegeId')
  LEFT JOIN "Branch" branch ON branch.id = COALESCE(student."branchId", a."newData"->>'branchId')
`;

function auditWhere(query: AuditReportQuery) {
  const filters: Prisma.Sql[] = [];
  if (query.studentUid) filters.push(Prisma.sql`COALESCE(student."studentUid", a."newData"->>'studentUid', a."oldData"->>'studentUid') = ${query.studentUid}`);
  if (query.adminId) filters.push(Prisma.sql`UPPER(actor."adminId") = ${query.adminId.toUpperCase()}`);
  if (query.collegeId) filters.push(Prisma.sql`college.id = ${query.collegeId}`);
  if (query.branchId) filters.push(Prisma.sql`branch.id = ${query.branchId}`);
  if (query.from) filters.push(Prisma.sql`a."createdAt" >= ${new Date(`${query.from}T00:00:00.000Z`)}`);
  if (query.to) {
    const end = new Date(`${query.to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    filters.push(Prisma.sql`a."createdAt" < ${end}`);
  }
  if (query.action) filters.push(Prisma.sql`a.action = ${query.action.toUpperCase()}`);
  return filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty;
}

function amount(value: string | null) {
  if (!value || !/^\d{1,12}(\.\d{1,2})?$/.test(value)) return null;
  return value;
}

function reference(value: string | null) {
  return value && value.length <= 100 ? value : null;
}

export async function getAuditReport(prisma: PrismaClient, query: AuditReportQuery) {
  const where = auditWhere(query);
  const [rows, counts] = await prisma.$transaction([
    prisma.$queryRaw<AuditRow[]>(Prisma.sql`
      SELECT a.id, a."createdAt", a.action, a.entity, actor."adminId" AS "actorId",
        CASE WHEN a.action IN ('STUDENT_PAYMENT_RECORDED', 'POCKET_MONEY_WITHDRAWAL_REQUESTED')
          THEN a."newData"->>'actorStudentUid' END AS "actorStudentUid",
        COALESCE(student."studentUid", a."newData"->>'studentUid', a."oldData"->>'studentUid') AS "studentUid",
        student.name AS "studentName", college.name AS "collegeName", branch.name AS "branchName",
        a."newData"->>'amount' AS amount, a."newData"->>'requestedAmount' AS "requestedAmount",
        a."newData"->>'approvedAmount' AS "approvedAmount", a."newData"->>'totalFee' AS "totalFee",
        a."newData"->>'totalAmount' AS "totalAmount", a."oldData"->>'courseFee' AS "previousCourseFee",
        a."newData"->>'courseFee' AS "courseFee", a."newData"->>'mode' AS mode,
        a."newData"->>'transactionNumber' AS "transactionNumber", a."newData"->>'receiptNumber' AS "receiptNumber"
      ${joins} ${where}
      ORDER BY a."createdAt" DESC, a.id DESC
      LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}
    `),
    prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`SELECT COUNT(*) AS total ${joins} ${where}`)
  ]);
  if (!counts[0]) throw new Error('Audit count query returned no result');
  const totalItems = Number(counts[0].total);
  return {
    records: rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      action: row.action,
      entity: row.entity,
      actor: row.actorId ? { type: 'ADMIN' as const, id: row.actorId }
        : row.actorStudentUid && row.actorStudentUid === row.studentUid
          ? { type: 'STUDENT' as const, id: row.actorStudentUid } : null,
      student: row.studentUid ? { studentUid: row.studentUid, name: row.studentName } : null,
      collegeName: row.collegeName,
      branchName: row.branchName,
      details: {
        amount: amount(row.amount),
        requestedAmount: amount(row.requestedAmount),
        approvedAmount: amount(row.approvedAmount),
        totalFee: amount(row.totalFee),
        totalAmount: amount(row.totalAmount),
        previousCourseFee: amount(row.previousCourseFee),
        courseFee: amount(row.courseFee),
        mode: ['ONLINE', 'CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER'].includes(row.mode ?? '') ? row.mode : null,
        transactionNumber: reference(row.transactionNumber),
        receiptNumber: reference(row.receiptNumber)
      }
    })),
    pagination: { page: query.page, pageSize: query.pageSize, totalItems, totalPages: Math.ceil(totalItems / query.pageSize) }
  };
}
