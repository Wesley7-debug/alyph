-- DropForeignKey
ALTER TABLE "AccountMetric" DROP CONSTRAINT "AccountMetric_brandId_fkey";

-- DropForeignKey
ALTER TABLE "AccountMetric" DROP CONSTRAINT "AccountMetric_socialAccountId_fkey";

-- DropForeignKey
ALTER TABLE "AccountMetric" DROP CONSTRAINT "AccountMetric_userId_fkey";

-- DropForeignKey
ALTER TABLE "AgentAction" DROP CONSTRAINT "AgentAction_observationId_fkey";

-- DropForeignKey
ALTER TABLE "AgentAction" DROP CONSTRAINT "AgentAction_runId_fkey";

-- DropForeignKey
ALTER TABLE "AgentMemory" DROP CONSTRAINT "AgentMemory_brandId_fkey";

-- DropForeignKey
ALTER TABLE "AgentMemory" DROP CONSTRAINT "AgentMemory_userId_fkey";

-- DropForeignKey
ALTER TABLE "AgentObservation" DROP CONSTRAINT "AgentObservation_brandId_fkey";

-- DropForeignKey
ALTER TABLE "AgentObservation" DROP CONSTRAINT "AgentObservation_userId_fkey";

-- DropForeignKey
ALTER TABLE "AgentRun" DROP CONSTRAINT "AgentRun_brandId_fkey";

-- DropForeignKey
ALTER TABLE "AgentRun" DROP CONSTRAINT "AgentRun_taskId_fkey";

-- DropForeignKey
ALTER TABLE "AgentRun" DROP CONSTRAINT "AgentRun_userId_fkey";

-- DropForeignKey
ALTER TABLE "MetricSnapshot" DROP CONSTRAINT "MetricSnapshot_brandId_fkey";

-- DropForeignKey
ALTER TABLE "MetricSnapshot" DROP CONSTRAINT "MetricSnapshot_userId_fkey";

-- DropForeignKey
ALTER TABLE "PostMetric" DROP CONSTRAINT "PostMetric_brandId_fkey";

-- DropForeignKey
ALTER TABLE "PostMetric" DROP CONSTRAINT "PostMetric_publicationId_fkey";

-- DropForeignKey
ALTER TABLE "PostMetric" DROP CONSTRAINT "PostMetric_userId_fkey";

-- DropIndex
DROP INDEX "AgentAction_observationId_actionType_key";

-- AlterTable
ALTER TABLE "AgentAction" DROP COLUMN "observationId",
DROP COLUMN "runId",
ADD COLUMN     "observation" JSONB,
ADD COLUMN     "observationKey" TEXT NOT NULL,
ADD COLUMN     "taskId" TEXT;

-- AlterTable
ALTER TABLE "AgentPolicy" ADD COLUMN     "memory" JSONB,
ADD COLUMN     "metrics" JSONB,
ADD COLUMN     "observationCount" INTEGER NOT NULL DEFAULT 0;

-- DropTable
DROP TABLE "AccountMetric";

-- DropTable
DROP TABLE "AgentMemory";

-- DropTable
DROP TABLE "AgentObservation";

-- DropTable
DROP TABLE "AgentRun";

-- DropTable
DROP TABLE "MetricSnapshot";

-- DropTable
DROP TABLE "PostMetric";

-- CreateIndex
CREATE UNIQUE INDEX "AgentAction_observationKey_actionType_key" ON "AgentAction"("observationKey", "actionType");

-- CreateIndex
CREATE INDEX "AgentTask_brandId_finishedAt_idx" ON "AgentTask"("brandId", "finishedAt");
