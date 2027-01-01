import { prisma } from '../lib/db';

export const usageRepository = {
  async tryAddMessage(userId: string, limit: number) {
    const updatedRows = await prisma.$executeRaw`
      INSERT INTO "DailyUsage" ("userId", day, count)
      VALUES (${userId}, (now() AT TIME ZONE 'UTC')::date, 1)
      ON CONFLICT ("userId", day)
      DO UPDATE SET count = "DailyUsage".count + 1
      WHERE "DailyUsage".count < ${limit}`;

    return updatedRows > 0;
  },
};
