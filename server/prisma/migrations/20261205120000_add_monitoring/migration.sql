-- Monitoring, keep-alive pings, worker heartbeats and the admin timeline.

CREATE TABLE "KeepAlivePing" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'external',
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responseMs" INTEGER,
    "userAgent" TEXT,
    "ipHash" TEXT,
    "verificationId" TEXT,
    "verificationStatus" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KeepAlivePing_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "KeepAlivePing_receivedAt_idx" ON "KeepAlivePing"("receivedAt");
CREATE INDEX "KeepAlivePing_status_receivedAt_idx" ON "KeepAlivePing"("status", "receivedAt");
CREATE INDEX "KeepAlivePing_verificationStatus_receivedAt_idx" ON "KeepAlivePing"("verificationStatus", "receivedAt");

CREATE TABLE "WorkerHeartbeat" (
    "id" TEXT NOT NULL,
    "workerKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'interval',
    "status" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "statusReason" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "expectedIntervalMs" INTEGER NOT NULL,
    "lastHeartbeatAt" TIMESTAMP(3),
    "lastExecutionAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastFailureAt" TIMESTAMP(3),
    "lastJobName" TEXT,
    "currentJob" TEXT,
    "lastError" TEXT,
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "totalRuns" INTEGER NOT NULL DEFAULT 0,
    "totalFailures" INTEGER NOT NULL DEFAULT 0,
    "averageDurationMs" INTEGER,
    "pendingJobs" INTEGER NOT NULL DEFAULT 0,
    "oldestPendingAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "stoppedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerHeartbeat_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkerHeartbeat_workerKey_key" ON "WorkerHeartbeat"("workerKey");
CREATE INDEX "WorkerHeartbeat_status_idx" ON "WorkerHeartbeat"("status");
CREATE INDEX "WorkerHeartbeat_lastHeartbeatAt_idx" ON "WorkerHeartbeat"("lastHeartbeatAt");
CREATE INDEX "WorkerHeartbeat_kind_status_idx" ON "WorkerHeartbeat"("kind", "status");

CREATE TABLE "MonitoringCheck" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'keep-alive',
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "workerCount" INTEGER NOT NULL DEFAULT 0,
    "healthyCount" INTEGER NOT NULL DEFAULT 0,
    "degradedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "stoppedCount" INTEGER NOT NULL DEFAULT 0,
    "unknownCount" INTEGER NOT NULL DEFAULT 0,
    "summary" TEXT NOT NULL DEFAULT '',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MonitoringCheck_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MonitoringCheck_startedAt_idx" ON "MonitoringCheck"("startedAt");
CREATE INDEX "MonitoringCheck_status_startedAt_idx" ON "MonitoringCheck"("status", "startedAt");

CREATE TABLE "MonitoringEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "workerKey" TEXT,
    "message" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MonitoringEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MonitoringEvent_createdAt_idx" ON "MonitoringEvent"("createdAt");
CREATE INDEX "MonitoringEvent_workerKey_createdAt_idx" ON "MonitoringEvent"("workerKey", "createdAt");
CREATE INDEX "MonitoringEvent_type_createdAt_idx" ON "MonitoringEvent"("type", "createdAt");
