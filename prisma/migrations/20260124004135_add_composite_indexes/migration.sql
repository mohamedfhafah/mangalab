-- CreateIndex
CREATE INDEX "Page_projectId_status_pageNumber_idx" ON "Page"("projectId", "status", "pageNumber");

-- CreateIndex
CREATE INDEX "ProcessingJob_projectId_status_createdAt_idx" ON "ProcessingJob"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Project_userId_createdAt_idx" ON "Project"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Project_userId_updatedAt_idx" ON "Project"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "UsageLog_userId_success_createdAt_idx" ON "UsageLog"("userId", "success", "createdAt");

-- CreateIndex
CREATE INDEX "UsageLog_ipAddress_createdAt_idx" ON "UsageLog"("ipAddress", "createdAt");

-- CreateIndex
CREATE INDEX "UsageLog_fingerprint_createdAt_idx" ON "UsageLog"("fingerprint", "createdAt");
