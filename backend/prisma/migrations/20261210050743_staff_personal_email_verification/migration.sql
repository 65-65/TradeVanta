-- AlterEnum
ALTER TYPE "TokenPurpose" ADD VALUE 'STAFF_CONTACT_EMAIL_VERIFICATION';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "personalEmail" TEXT,
ADD COLUMN     "personalEmailVerifiedAt" TIMESTAMP(3);
