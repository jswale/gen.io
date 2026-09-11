-- CreateTable
CREATE TABLE "Story" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "title" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Story_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "Tree" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Story_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Story_treeId_idx" ON "Story"("treeId");

-- CreateIndex
CREATE INDEX "Story_eventId_idx" ON "Story"("eventId");

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Media" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "personId" TEXT,
    "eventId" TEXT,
    "type" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "storageReference" TEXT NOT NULL,
    "title" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'TREE_MEMBERS',
    "sensitivity" TEXT NOT NULL DEFAULT 'NORMAL',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Media_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "Tree" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Media_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Media_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Media" ("id", "treeId", "personId", "type", "filename", "mimeType", "size", "checksum", "storageReference", "title", "visibility", "sensitivity", "createdAt", "updatedAt") SELECT "id", "treeId", "personId", "type", "filename", "mimeType", "size", "checksum", "storageReference", "title", "visibility", "sensitivity", "createdAt", "updatedAt" FROM "Media";
DROP TABLE "Media";
ALTER TABLE "new_Media" RENAME TO "Media";
CREATE INDEX "Media_treeId_idx" ON "Media"("treeId");
CREATE INDEX "Media_personId_idx" ON "Media"("personId");
CREATE INDEX "Media_eventId_idx" ON "Media"("eventId");
CREATE TABLE "new_Assertion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "treeId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "predicate" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "citationId" TEXT,
    "eventId" TEXT,
    "confidence" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Assertion_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "Tree" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assertion_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Person" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assertion_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assertion_citationId_fkey" FOREIGN KEY ("citationId") REFERENCES "Citation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Assertion_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Assertion" ("id", "treeId", "subjectId", "predicate", "value", "sourceId", "citationId", "confidence", "notes", "createdAt", "updatedAt") SELECT "id", "treeId", "subjectId", "predicate", "value", "sourceId", "citationId", "confidence", "notes", "createdAt", "updatedAt" FROM "Assertion";
DROP TABLE "Assertion";
ALTER TABLE "new_Assertion" RENAME TO "Assertion";
CREATE INDEX "Assertion_treeId_idx" ON "Assertion"("treeId");
CREATE INDEX "Assertion_subjectId_idx" ON "Assertion"("subjectId");
CREATE INDEX "Assertion_sourceId_idx" ON "Assertion"("sourceId");
CREATE INDEX "Assertion_eventId_idx" ON "Assertion"("eventId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
