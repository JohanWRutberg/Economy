-- CreateTable
CREATE TABLE "WishChange" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "change" JSONB NOT NULL,
    "undone" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WishChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WishChange_userId_id_idx" ON "WishChange"("userId", "id");

-- AddForeignKey
ALTER TABLE "WishChange" ADD CONSTRAINT "WishChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

