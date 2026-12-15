-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('PORTAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('SysAdmin', 'CloudDevOps', 'SRE', 'CybersecuritySOC', 'Other');

-- CreateEnum
CREATE TYPE "RoleType" AS ENUM ('Intern', 'Trainee', 'Excluded');

-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('OnSite', 'Hybrid', 'Remote', 'Unknown');

-- CreateEnum
CREATE TYPE "TrackStatus" AS ENUM ('Saved', 'Applied', 'Interviewing', 'Rejected', 'Offer');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('Running', 'Success', 'Failed');

-- CreateTable
CREATE TABLE "sources" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "robotsNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_listings" (
    "id" SERIAL NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "rawId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "parsedAt" TIMESTAMP(3),

    CONSTRAINT "raw_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" SERIAL NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "roleType" "RoleType" NOT NULL,
    "location" TEXT NOT NULL,
    "workMode" "WorkMode" NOT NULL,
    "postedDate" DATE,
    "closingDate" DATE,
    "skills" TEXT[],
    "applyUrl" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_sources" (
    "id" SERIAL NOT NULL,
    "jobId" INTEGER NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "rawListingId" INTEGER NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "applyUrl" TEXT NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_tracking" (
    "id" SERIAL NOT NULL,
    "jobId" INTEGER NOT NULL,
    "status" "TrackStatus" NOT NULL,
    "notes" TEXT,
    "appliedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_tracking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrape_runs" (
    "id" SERIAL NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "status" "RunStatus" NOT NULL DEFAULT 'Running',
    "itemsFound" INTEGER NOT NULL DEFAULT 0,
    "itemsNew" INTEGER NOT NULL DEFAULT 0,
    "itemsChanged" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "scrape_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sources_name_key" ON "sources"("name");

-- CreateIndex
CREATE UNIQUE INDEX "raw_listings_sourceId_rawId_key" ON "raw_listings"("sourceId", "rawId");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_fingerprint_key" ON "jobs"("fingerprint");

-- CreateIndex
CREATE INDEX "jobs_isActive_closingDate_idx" ON "jobs"("isActive", "closingDate");

-- CreateIndex
CREATE UNIQUE INDEX "job_sources_rawListingId_key" ON "job_sources"("rawListingId");

-- CreateIndex
CREATE INDEX "job_sources_jobId_idx" ON "job_sources"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "user_tracking_jobId_key" ON "user_tracking"("jobId");

-- CreateIndex
CREATE INDEX "scrape_runs_sourceId_startedAt_idx" ON "scrape_runs"("sourceId", "startedAt");

-- AddForeignKey
ALTER TABLE "raw_listings" ADD CONSTRAINT "raw_listings_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_rawListingId_fkey" FOREIGN KEY ("rawListingId") REFERENCES "raw_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tracking" ADD CONSTRAINT "user_tracking_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrape_runs" ADD CONSTRAINT "scrape_runs_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
