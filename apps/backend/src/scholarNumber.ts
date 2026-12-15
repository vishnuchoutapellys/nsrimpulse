import { Prisma } from '@prisma/client';

export const SCHOLAR_NUMBER_START = 5_540_463;
export const SCHOLAR_NUMBER_MIN = 1_000_000;
export const SCHOLAR_NUMBER_MAX = 9_999_999;
export const scholarNumberPattern = /^\d{7}$/;

export function hasTripleConsecutiveDigits(value: string) {
  return /(.)\1\1/.test(value);
}

export function isValidScholarNumber(value: string) {
  const numericValue = Number(value);
  return scholarNumberPattern.test(value)
    && numericValue >= SCHOLAR_NUMBER_START
    && numericValue <= SCHOLAR_NUMBER_MAX
    && !hasTripleConsecutiveDigits(value);
}

export function findNextScholarNumber(start: number, reserved: ReadonlySet<string>) {
  let candidate = Math.max(start, SCHOLAR_NUMBER_START);
  while (candidate <= SCHOLAR_NUMBER_MAX) {
    const scholarNumber = String(candidate);
    candidate += 1;
    if (isValidScholarNumber(scholarNumber) && !reserved.has(scholarNumber)) {
      return { scholarNumber, nextCandidate: candidate };
    }
  }
  throw new Error('No valid seven-digit Scholar Numbers remain');
}

export async function allocateScholarNumber(transaction: Prisma.TransactionClient) {
  await transaction.$executeRaw`
    INSERT INTO "ScholarNumberSequence" ("id", "nextCandidate", "updatedAt")
    VALUES (1, ${SCHOLAR_NUMBER_START}, CURRENT_TIMESTAMP)
    ON CONFLICT ("id") DO NOTHING
  `;

  const rows = await transaction.$queryRaw<Array<{ nextCandidate: number }>>`
    SELECT "nextCandidate"
    FROM "ScholarNumberSequence"
    WHERE "id" = 1
    FOR UPDATE
  `;
  const sequence = rows[0];
  if (!sequence) throw new Error('Scholar Number sequence is not initialized');

  let candidate = sequence.nextCandidate;
  while (candidate <= SCHOLAR_NUMBER_MAX) {
    const next = findNextScholarNumber(candidate, new Set());
    const scholarNumber = next.scholarNumber;
    candidate = next.nextCandidate;
    const existing = await transaction.scholarNumberAllocation.findUnique({ where: { scholarNumber } });
    if (existing) continue;

    await transaction.scholarNumberAllocation.create({ data: { scholarNumber } });
    await transaction.scholarNumberSequence.update({
      where: { id: 1 },
      data: { nextCandidate: candidate }
    });
    return scholarNumber;
  }

  throw new Error('No valid seven-digit Scholar Numbers remain');
}
