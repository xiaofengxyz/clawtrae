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
      version: {
        increment: 1,
      },
    },
  });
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
