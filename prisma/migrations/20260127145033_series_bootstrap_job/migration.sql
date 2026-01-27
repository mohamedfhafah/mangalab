-- CreateTable
CREATE TABLE "SeriesBootstrapJob" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "projectId" TEXT,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "metadata" JSONB,
    "lastError" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeriesBootstrapJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeriesBootstrapJob_seriesId_idx" ON "SeriesBootstrapJob"("seriesId");

-- CreateIndex
CREATE INDEX "SeriesBootstrapJob_seriesId_status_createdAt_idx" ON "SeriesBootstrapJob"("seriesId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SeriesBootstrapJob_projectId_idx" ON "SeriesBootstrapJob"("projectId");

-- AddForeignKey
ALTER TABLE "SeriesBootstrapJob" ADD CONSTRAINT "SeriesBootstrapJob_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeriesBootstrapJob" ADD CONSTRAINT "SeriesBootstrapJob_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
