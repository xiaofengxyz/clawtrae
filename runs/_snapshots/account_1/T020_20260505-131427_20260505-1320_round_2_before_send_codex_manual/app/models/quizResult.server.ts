import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function submitQuizResult(
  userId: string,
  quizId: string,
  score: number,
  totalPoints: number,
  isPassed: boolean
) {
  return prisma.quizResult.upsert({
    where: { quizId_userId: { quizId, userId } },
    create: {
      quizId,
      userId,
      score,
      totalPoints,
      attemptCount: 1,
      isPassed,
      submittedAt: new Date(),
    },
    update: {
      score,
      totalPoints,
      isPassed,
      submittedAt: new Date(),
      attemptCount: {
        increment: 1,
      },
    },
  });
}

export async function getQuizResult(userId: string, quizId: string) {
  return prisma.quizResult.findUnique({
    where: { quizId_userId: { quizId, userId } },
  });
}

export async function getUserQuizResults(userId: string) {
  return prisma.quizResult.findMany({
    where: { userId },
    include: { quiz: true },
  });
}