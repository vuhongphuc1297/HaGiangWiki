BEGIN;

CREATE TABLE "ExpenseCategory" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExpenseCategory_tripId_fkey" FOREIGN KEY ("tripId")
        REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ExpenseCategory_tripId_nameKey_key" ON "ExpenseCategory"("tripId", "nameKey");

COMMIT;
