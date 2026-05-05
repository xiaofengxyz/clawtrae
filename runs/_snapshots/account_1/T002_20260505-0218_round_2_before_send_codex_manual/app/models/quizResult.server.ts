import { prisma } from "~/utils/db.server";

export async function submitQuizResult(
  userId: string,
  quizId: string,
  score?: number,
  passed?: boolean
) {
  return prisma.quizResult.upsert({
    where: {
      userId_quizId: { userId, quizId },
    },
    create: {
      userId,
      quizId,
      attemptCount: 1,
      score,
      passed,
    },
    update: {
      attemptCount: {
        increment: 1,
      },
      score,
      passed,
      submittedAt: new Date(),
    },
  });
}

export async function submitQuizResultWithOptimisticLock(
  userId: string,
  quizId: string,
  score?: number,
  passed?: boolean
) {
  const MAX_RETRIES = 3;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const existing = await prisma.quizResult.findUnique({
        where: {
          userId_quizId: { userId, quizId },
        },
      });

      if (!existing) {
        return prisma.quizResult.create({
          data: {
            userId,
            quizId,
            attemptCount: 1,
            score,
            passed,
          },
        });
      }

      return prisma.quizResult.update({
        where: {
          userId_quizId: { userId, quizId },
          version: existing.version,
        },
        data: {
          attemptCount: existing.attemptCount + 1,
          score,
          passed,
          submittedAt: new Date(),
          version: existing.version + 1,
        },
      });
    } catch (error) {
      if (attempt === MAX_RETRIES - 1) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }

  throw new Error("Failed to submit quiz result after max retries");
}

export async function getQuizResult(userId: string, quizId: string) {
  return prisma.quizResult.findUnique({
    where: {
      userId_quizId: { userId, quizId },
    },
  });
}

export async function getUserQuizResults(userId: string) {
  return prisma.quizResult.findMany({
    where: { userId },
    orderBy: { submittedAt: "desc" },
  });
}
