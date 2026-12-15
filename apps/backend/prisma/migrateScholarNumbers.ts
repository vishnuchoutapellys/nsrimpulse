import { PrismaClient } from '@prisma/client';
import {
  SCHOLAR_NUMBER_START,
  SCHOLAR_NUMBER_MAX,
  isValidScholarNumber,
} from '../src/scholarNumber.js';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

type StudentRow = { id: string; studentUid: string };
type AllocationRow = { scholarNumber: string; studentId: string | null };

function nextCandidate(start: number, reserved: Set<string>) {
  let candidate = Math.max(start, SCHOLAR_NUMBER_START);
  while (candidate <= SCHOLAR_NUMBER_MAX) {
    const value = String(candidate);
    candidate += 1;
    if (isValidScholarNumber(value) && !reserved.has(value)) return { value, next: candidate };
  }
  throw new Error('No valid seven-digit Scholar Numbers remain during migration');
}

async function buildPlan(students: StudentRow[], allocations: AllocationRow[], sequenceNext: number) {
  const reserved = new Set(allocations.map((allocation) => allocation.scholarNumber));
  const allocationByNumber = new Map(allocations.map((allocation) => [allocation.scholarNumber, allocation.studentId]));
  const preserved = students.filter((student) => {
    if (!isValidScholarNumber(student.studentUid)) return false;
    const allocatedStudentId = allocationByNumber.get(student.studentUid);
    return allocatedStudentId === undefined || allocatedStudentId === student.id;
  });
  for (const student of preserved) reserved.add(student.studentUid);

  let cursor = Math.max(
    sequenceNext,
    SCHOLAR_NUMBER_START,
    ...Array.from(reserved, (value) => Number(value) + 1)
  );
  const replacements = students.filter((student) => !preserved.includes(student));
  const replacementPlan = replacements.map((student) => {
    const result = nextCandidate(cursor, reserved);
    reserved.add(result.value);
    cursor = result.next;
    return { studentId: student.id, previousStudentUid: student.studentUid, studentUid: result.value };
  });

  return {
    preserved: preserved.map((student) => ({ studentId: student.id, studentUid: student.studentUid })),
    replacements: replacementPlan,
    nextCandidate: cursor
  };
}

async function main() {
  const students = await prisma.student.findMany({
    select: { id: true, studentUid: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
  });
  const allocations = await prisma.scholarNumberAllocation.findMany({
    select: { scholarNumber: true, studentId: true }
  });
  const sequence = await prisma.scholarNumberSequence.findUnique({ where: { id: 1 } });
  const plan = await buildPlan(students, allocations, sequence?.nextCandidate ?? SCHOLAR_NUMBER_START);

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    totalStudentRecords: students.length,
    validScholarNumbersPreserved: plan.preserved.length,
    newScholarNumbersGenerated: plan.replacements.length,
    legacyOrInvalidScholarNumbersMigrated: plan.replacements.filter((item) => !/^\d{7}$/.test(item.previousStudentUid)).length,
    duplicateScholarNumbersCorrected: 0,
    missingScholarNumbersAssigned: plan.replacements.filter((item) => !item.previousStudentUid).length,
    invalidScholarNumbersCorrected: plan.replacements.filter((item) => Boolean(item.previousStudentUid) && /^\d{7}$/.test(item.previousStudentUid)).length,
    failedRecords: 0,
    nextCandidate: plan.nextCandidate
  }, null, 2));

  if (!apply) return;

  await prisma.$transaction(async (transaction) => {
    await transaction.scholarNumberSequence.upsert({
      where: { id: 1 },
      update: { nextCandidate: Math.max(sequence?.nextCandidate ?? SCHOLAR_NUMBER_START, plan.nextCandidate) },
      create: { id: 1, nextCandidate: plan.nextCandidate }
    });

    for (const item of plan.preserved) {
      const existing = await transaction.scholarNumberAllocation.findUnique({ where: { scholarNumber: item.studentUid } });
      if (existing && existing.studentId !== item.studentId) {
        throw new Error(`Scholar Number ${item.studentUid} is allocated to another student`);
      }
      if (!existing) {
        await transaction.scholarNumberAllocation.create({
          data: { scholarNumber: item.studentUid, studentId: item.studentId }
        });
      }
    }

    for (const item of plan.replacements) {
      await transaction.scholarNumberAllocation.create({
        data: { scholarNumber: item.studentUid, studentId: item.studentId }
      });
      await transaction.student.update({
        where: { id: item.studentId },
        data: { studentUid: item.studentUid }
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 30_000 });

  console.log('Scholar Number migration applied successfully.');
}

main()
  .catch((error) => {
    console.error('Scholar Number migration failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
