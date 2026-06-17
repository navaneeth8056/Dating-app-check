-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'LOBBY', 'RUNNING', 'FINISHED');

-- CreateEnum
CREATE TYPE "EventPhase" AS ENUM ('LOBBY', 'DATE', 'BREAK', 'FINISHED');

-- CreateEnum
CREATE TYPE "EventMode" AS ENUM ('PLANNED', 'INSTANT');

-- CreateEnum
CREATE TYPE "PresenceStatus" AS ENUM ('WAITING', 'IN_ROOM', 'LEFT', 'SKIPPED');

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" "EventMode" NOT NULL DEFAULT 'PLANNED',
    "status" "EventStatus" NOT NULL DEFAULT 'DRAFT',
    "phase" "EventPhase" NOT NULL DEFAULT 'LOBBY',
    "totalRounds" INTEGER NOT NULL DEFAULT 0,
    "roundSeconds" INTEGER NOT NULL DEFAULT 420,
    "breakSeconds" INTEGER NOT NULL DEFAULT 60,
    "currentRound" INTEGER NOT NULL DEFAULT -1,
    "roundStartedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Participant" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "age" INTEGER,
    "gender" TEXT,
    "seeking" TEXT,
    "phone" TEXT,
    "details" JSONB,
    "accessCode" TEXT,
    "accessToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Round" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,

    CONSTRAINT "Round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pairing" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "aId" TEXT NOT NULL,
    "bId" TEXT,
    "roomName" TEXT,
    "roomUrl" TEXT,
    "aToken" TEXT,
    "bToken" TEXT,

    CONSTRAINT "Pairing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoundState" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "roundIndex" INTEGER NOT NULL,
    "status" "PresenceStatus" NOT NULL DEFAULT 'WAITING',
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoundState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Participant_accessToken_key" ON "Participant"("accessToken");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_eventId_email_key" ON "Participant"("eventId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_eventId_accessCode_key" ON "Participant"("eventId", "accessCode");

-- CreateIndex
CREATE UNIQUE INDEX "Round_eventId_index_key" ON "Round"("eventId", "index");

-- CreateIndex
CREATE UNIQUE INDEX "Pairing_roomName_key" ON "Pairing"("roomName");

-- CreateIndex
CREATE UNIQUE INDEX "RoundState_participantId_roundIndex_key" ON "RoundState"("participantId", "roundIndex");

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pairing" ADD CONSTRAINT "Pairing_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pairing" ADD CONSTRAINT "Pairing_aId_fkey" FOREIGN KEY ("aId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pairing" ADD CONSTRAINT "Pairing_bId_fkey" FOREIGN KEY ("bId") REFERENCES "Participant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundState" ADD CONSTRAINT "RoundState_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
