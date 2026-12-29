CREATE TABLE "AdminPasswordResetChallenge" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "role" "RoleName" NOT NULL,
  "email" TEXT,
  "credentialVersion" TEXT,
  "otpHash" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attemptsRemaining" INTEGER NOT NULL DEFAULT 5,
  "verifiedAt" TIMESTAMP(3),
  "resetTokenHash" TEXT,
  "resetTokenExpiresAt" TIMESTAMP(3),
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminPasswordResetChallenge_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdminPasswordResetChallenge_resetTokenHash_key" ON "AdminPasswordResetChallenge"("resetTokenHash");
CREATE INDEX "AdminPasswordResetChallenge_userId_createdAt_idx" ON "AdminPasswordResetChallenge"("userId", "createdAt");
CREATE INDEX "AdminPasswordResetChallenge_expiresAt_idx" ON "AdminPasswordResetChallenge"("expiresAt");
ALTER TABLE "AdminPasswordResetChallenge" ADD CONSTRAINT "AdminPasswordResetChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AdminRecoveryRateLimit" (
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminRecoveryRateLimit_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "AdminRecoveryRateLimit_expiresAt_idx" ON "AdminRecoveryRateLimit"("expiresAt");
