import { PrismaClient, StudentStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config({ path: new URL('../../../.env', import.meta.url) });
const prisma = new PrismaClient();
const studentUid = '5540463';
const adminId = 'NSRADMIN-001';

async function main() {
  const state = await prisma.state.upsert({ where: { name: 'Telangana' }, update: {}, create: { name: 'Telangana' } });
  const location = await prisma.location.upsert({ where: { stateId_name: { stateId: state.id, name: 'Pragathi Nagar' } }, update: {}, create: { name: 'Pragathi Nagar', stateId: state.id } });
  const college = await prisma.college.findFirst({ where: { name: 'NSR Impulse Educational Institutions', locationId: location.id } }) ?? await prisma.college.create({ data: { name: 'NSR Impulse Educational Institutions', locationId: location.id } });
  const branch = await prisma.branch.upsert({ where: { collegeId_name: { collegeId: college.id, name: 'Pragathi Nagar Campus' } }, update: {}, create: { name: 'Pragathi Nagar Campus', collegeId: college.id } });
  const adminPasswordHash = await bcrypt.hash('NSRADMIN@2026', 12);
  const existingAdmin = await prisma.user.findFirst({ where: { OR: [{ adminId }, { adminId: 'NSRTSADMMIN-001' }, { email: 'admin.pragathinagar@nsrimpulse.com' }] } });
  const collegeAdmin = existingAdmin
    ? await prisma.user.update({ where: { id: existingAdmin.id }, data: { adminId, email: 'admin.pragathinagar@nsrimpulse.com', passwordHash: adminPasswordHash, isActive: true } })
    : await prisma.user.create({ data: { adminId, email: 'admin.pragathinagar@nsrimpulse.com', passwordHash: adminPasswordHash } });
  await prisma.userRole.upsert({ where: { userId_role: { userId: collegeAdmin.id, role: 'COLLEGE_ADMIN' } }, update: {}, create: { userId: collegeAdmin.id, role: 'COLLEGE_ADMIN' } });
  const existingScope = await prisma.collegeAdminScope.findFirst({ where: { userId: collegeAdmin.id, collegeId: college.id, branchId: branch.id } });
  if (!existingScope) await prisma.collegeAdminScope.create({ data: { userId: collegeAdmin.id, collegeId: college.id, branchId: branch.id } });
  const course = await prisma.course.upsert({ where: { programType_name: { programType: 'INTERMEDIATE', name: 'MPC' } }, update: {}, create: { programType: 'INTERMEDIATE', name: 'MPC' } });
  for (const name of ['BiPC', 'MEC', 'HEC']) {
    await prisma.course.upsert({
      where: { programType_name: { programType: 'INTERMEDIATE', name } },
      update: {},
      create: { programType: 'INTERMEDIATE', name }
    });
  }
  const feeStructure = await prisma.feeStructure.upsert({ where: { courseId_academicYear: { courseId: course.id, academicYear: '2026-2027' } }, update: { totalAmount: '180000' }, create: { courseId: course.id, academicYear: '2026-2027', totalAmount: '180000' } });
  const studentData = { studentUid, name: 'CH Vishnu', age: 26, mobile: '9014249898', email: 'vishnuchoutapellys@gmail.com', fatherName: 'Nagabushanam', address: 'Hyderabad, Bachupally', village: 'Hyderabad, Bachupally', pin: '500090', admissionYear: 2026, academicYear: '2026-2027', status: StudentStatus.ACTIVE, collegeId: college.id, branchId: branch.id, courseId: course.id };
  const existingStudent = await prisma.student.findFirst({ where: { OR: [{ studentUid }, { studentUid: 'NSRTSHYD-001' }, { mobile: studentData.mobile }] } });
  const student = existingStudent
    ? await prisma.student.update({ where: { id: existingStudent.id }, data: studentData })
    : await prisma.student.create({ data: studentData });
  await prisma.scholarNumberAllocation.upsert({
    where: { scholarNumber: studentUid },
    update: { studentId: student.id },
    create: { scholarNumber: studentUid, studentId: student.id }
  });
  await prisma.scholarNumberSequence.updateMany({
    where: { id: 1, nextCandidate: { lt: 5540464 } },
    data: { nextCandidate: 5540464 }
  });
  const passwordHash = await bcrypt.hash('NSRHYD@2026', 12);
  const account = await prisma.studentAccount.upsert({ where: { studentId: student.id }, update: { email: student.email, passwordHash, mustChangePassword: false, failedLoginAttempts: 0, lockedUntil: null, passwordChangedAt: new Date() }, create: { studentId: student.id, email: student.email, passwordHash, mustChangePassword: false, passwordChangedAt: new Date() } });
  await prisma.passwordResetChallenge.deleteMany({ where: { accountId: account.id } });
  const assignment = await prisma.feeAssignment.upsert({ where: { id: `demo-fee-${student.id}` }, update: { originalAmount: '180000', feeStructureId: feeStructure.id }, create: { id: `demo-fee-${student.id}`, studentId: student.id, feeStructureId: feeStructure.id, originalAmount: '180000' } });
  const existingInstallments = await prisma.feeInstallment.findMany({ where: { feeAssignmentId: assignment.id }, orderBy: { dueDate: 'asc' } });
  const seedDiscounts = await prisma.studentDiscount.findMany({ where: { feeAssignmentId: assignment.id }, select: { amount: true } });
  const seedDiscountTotal = seedDiscounts.reduce((total, discount) => total + Number(discount.amount), 0);
  const seedNetPayable = Math.max(0, Math.ceil(180000 - seedDiscountTotal));
  const seedFirstInstallment = seedDiscountTotal <= 60000 ? 60000 : Math.ceil(seedNetPayable / 3);
  const installmentData = [
    { dueDate: new Date('2026-10-15T00:00:00+05:30'), amount: String(seedFirstInstallment) },
    { dueDate: new Date('2027-10-15T00:00:00+05:30'), amount: String(seedFirstInstallment) },
    { dueDate: new Date('2028-10-15T00:00:00+05:30'), amount: String(seedNetPayable - 2 * seedFirstInstallment) }
  ];
  for (const [index, data] of installmentData.entries()) {
    const existing = existingInstallments[index];
    if (existing) await prisma.feeInstallment.update({ where: { id: existing.id }, data });
    else await prisma.feeInstallment.create({ data: { feeAssignmentId: assignment.id, ...data } });
  }
  console.log(`Seeded student ${student.studentUid} with a 180000 INR fee assignment and three installments.`);
  // --- 1. SEED SUPER ADMIN ---
  const superAdminId = 'SUPERADMIN-001';
  const superAdminEmail = 'superadmin@nsrimpulse.com';
  const superAdminPasswordHash = await bcrypt.hash('SuperAdmin@2026', 12);

  const existingSuperAdmin = await prisma.user.findFirst({
    where: { OR: [{ adminId: superAdminId }, { email: superAdminEmail }] }
  });

  const superAdmin = existingSuperAdmin
    ? await prisma.user.update({
      where: { id: existingSuperAdmin.id },
      data: { adminId: superAdminId, email: superAdminEmail, passwordHash: superAdminPasswordHash, isActive: true }
    })
    : await prisma.user.create({
      data: { adminId: superAdminId, email: superAdminEmail, passwordHash: superAdminPasswordHash, isActive: true }
    });

  await prisma.userRole.upsert({
    where: { userId_role: { userId: superAdmin.id, role: 'SUPER_ADMIN' } },
    update: {},
    create: { userId: superAdmin.id, role: 'SUPER_ADMIN' }
  });
  console.log(`Seeded Super Admin account: ${superAdmin.adminId}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
