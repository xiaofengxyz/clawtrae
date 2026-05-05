import { prisma } from "~/utils/db.server";
import { UserQuizKey } from "~/utils/shared.server";
import type { QuizResult } from "@prisma/client";

function buildQuizResultWhereKey(key: UserQuizKey) {
  return { userId_quizId: key };
}

async function findQuizResultByKey(key: UserQuizKey): Promise<QuizResult | null> {
  return prisma.quizResult.findUnique({
    where: buildQuizResultWhereKey(key),
  });
}

export async function submitQuizResult(
  userId: string,
  quizId: string,
  score?: number,
  passed?: boolean
) {
  const key: UserQuizKey = { userId, quizId };

  return prisma.quizResult.upsert({
    where: buildQuizResultWhereKey(key),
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
  const key: UserQuizKey = { userId, quizId };

  return prisma.quizResult.upsert({
    where: buildQuizResultWhereKey(key),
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
  const key: UserQuizKey = { userId, quizId };
  return findQuizResultByKey(key);
}

export async function getUserQuizResults(userId: string) {
  return prisma.quizResult.findMany({
    where: { userId },
    orderBy: { submittedAt: "desc" },
  });
}

export async function getOrCreateQuizResult(
  userId: string,
  quizId: string
): Promise<QuizResult> {
  const key: UserQuizKey = { userId, quizId };
  const existing = await findQuizResultByKey(key);

  if (existing) {
    return existing;
  }

  return prisma.quizResult.create({
    data: {
      userId,
      quizId,
      attemptCount: 0,
    },
  });
}
