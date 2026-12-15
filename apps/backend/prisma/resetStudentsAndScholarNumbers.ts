import { PrismaClient } from '@prisma/client';
import { SCHOLAR_NUMBER_START } from '../src/scholarNumber.js';

const prisma = new PrismaClient();
const confirmation = '--confirm-delete-all-students';

async function main() {
  if (!process.argv.includes(confirmation)) {
    throw new Error(`Refusing destructive reset. Re-run with ${confirmation}.`);
  }

  const students = await prisma.student.findMany({
    select: {
      id: true,
      studentUid: true,
      name: true,
      account: { select: { id: true } },
      feeAssignments: {
        select: {
          id: true,
          installments: { select: { id: true } },
          discounts: { select: { discountId: true } }
        }
      },
      payments: { select: { id: true } },
      pocketMoneyWithdrawals: { select: { id: true } },
      statusHistory: { select: { id: true } }
    }
  });

  if (!students.length) {
    await prisma.scholarNumberAllocation.deleteMany();
    await prisma.scholarNumberSequence.upsert({
      where: { id: 1 },
      update: { nextCandidate: SCHOLAR_NUMBER_START },
      create: { id: 1, nextCandidate: SCHOLAR_NUMBER_START }
    });
    console.log('No students found. Scholar Number sequence reset to 5540463.');
    return;
  }

  const studentIds = students.map((student) => student.id);
  const accountIds = students.flatMap((student) => student.account ? [student.account.id] : []);
  const feeAssignmentIds = students.flatMap((student) => student.feeAssignments.map((assignment) => assignment.id));
  const installmentIds = students.flatMap((student) => student.feeAssignments.flatMap((assignment) => assignment.installments.map((installment) => installment.id)));
  const paymentIds = students.flatMap((student) => student.payments.map((payment) => payment.id));
  const discountIds = Array.from(new Set(students.flatMap((student) => student.feeAssignments.flatMap((assignment) => assignment.discounts.map((discount) => discount.discountId)))));

  await prisma.$transaction(async (transaction) => {
    await transaction.paymentAllocation.deleteMany({
      where: {
        OR: [
          { paymentId: { in: paymentIds } },
          { installmentId: { in: installmentIds } }
        ]
      }
    });
    await transaction.receipt.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await transaction.payment.deleteMany({ where: { id: { in: paymentIds } } });
    await transaction.pocketMoneyWithdrawal.deleteMany({ where: { id: { in: students.flatMap((student) => student.pocketMoneyWithdrawals.map((withdrawal) => withdrawal.id)) } } });
    await transaction.studentDiscount.deleteMany({ where: { feeAssignmentId: { in: feeAssignmentIds } } });
    await transaction.feeInstallment.deleteMany({ where: { id: { in: installmentIds } } });
    await transaction.feeAssignment.deleteMany({ where: { id: { in: feeAssignmentIds } } });
    await transaction.discount.deleteMany({ where: { id: { in: discountIds }, studentDiscounts: { none: {} } } });
    await transaction.studentStatusHistory.deleteMany({ where: { id: { in: students.flatMap((student) => student.statusHistory.map((history) => history.id)) } } });
    await transaction.passwordResetChallenge.deleteMany({ where: { accountId: { in: accountIds } } });
    await transaction.studentAccount.deleteMany({ where: { id: { in: accountIds } } });
    await transaction.scholarNumberAllocation.deleteMany();
    await transaction.student.deleteMany({ where: { id: { in: studentIds } } });
    await transaction.scholarNumberSequence.upsert({
      where: { id: 1 },
      update: { nextCandidate: SCHOLAR_NUMBER_START },
      create: { id: 1, nextCandidate: SCHOLAR_NUMBER_START }
    });
  }, { isolationLevel: 'Serializable', timeout: 30_000 });

  console.log(JSON.stringify({
    deletedStudents: students.map((student) => ({ id: student.id, studentUid: student.studentUid, name: student.name })),
    deletedStudentCount: students.length,
    scholarNumberSequenceResetTo: String(SCHOLAR_NUMBER_START)
  }, null, 2));
}

main()
  .catch((error) => {
    console.error('Student reset failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
