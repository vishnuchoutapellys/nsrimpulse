CREATE TABLE "ScholarNumberSequence" (
    "id" INTEGER NOT NULL,
    "nextCandidate" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScholarNumberSequence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ScholarNumberAllocation" (
    "scholarNumber" TEXT NOT NULL,
    "studentId" TEXT,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScholarNumberAllocation_pkey" PRIMARY KEY ("scholarNumber")
);

CREATE UNIQUE INDEX "ScholarNumberAllocation_studentId_key" ON "ScholarNumberAllocation"("studentId");
CREATE INDEX "ScholarNumberAllocation_studentId_idx" ON "ScholarNumberAllocation"("studentId");

ALTER TABLE "ScholarNumberAllocation"
ADD CONSTRAINT "ScholarNumberAllocation_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "Student"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "ScholarNumberSequence" ("id", "nextCandidate", "updatedAt")
VALUES (1, 5540463, CURRENT_TIMESTAMP);
