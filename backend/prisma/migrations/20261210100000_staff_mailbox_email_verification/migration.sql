-- Track company mailbox verification independently from personal-email verification.
ALTER TABLE "StaffMailbox"
ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

-- Separate single-use links for the two onboarding verification stages.
ALTER TYPE "TokenPurpose" ADD VALUE 'STAFF_PERSONAL_EMAIL_VERIFICATION';
ALTER TYPE "TokenPurpose" ADD VALUE 'STAFF_COMPANY_EMAIL_VERIFICATION';
