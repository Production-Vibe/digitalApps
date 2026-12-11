-- CreateTable
CREATE TABLE "EmployeeApplication" (
    "id" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "EmployeeRole" NOT NULL,
    "passwordHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "processedBy" TEXT,
    "rejectionReason" TEXT,

    CONSTRAINT "EmployeeApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeApplication_login_key" ON "EmployeeApplication"("login");

-- CreateIndex
CREATE INDEX "EmployeeApplication_status_idx" ON "EmployeeApplication"("status");

-- CreateIndex
CREATE INDEX "EmployeeApplication_login_idx" ON "EmployeeApplication"("login");
