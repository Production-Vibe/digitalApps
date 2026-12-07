-- CreateTable
CREATE TABLE "BomLink" (
    "parentCode" TEXT NOT NULL,
    "childCode" TEXT NOT NULL,
    "qty" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "BomLink_pkey" PRIMARY KEY ("parentCode","childCode")
);

-- CreateIndex
CREATE INDEX "BomLink_childCode_idx" ON "BomLink"("childCode");

-- AddForeignKey
ALTER TABLE "BomLink" ADD CONSTRAINT "BomLink_parentCode_fkey" FOREIGN KEY ("parentCode") REFERENCES "Catalog"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BomLink" ADD CONSTRAINT "BomLink_childCode_fkey" FOREIGN KEY ("childCode") REFERENCES "Catalog"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
