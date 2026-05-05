import { prisma } from "~/utils/db.server";
import {
  executeIdempotentOperation,
  isProgressCompleted,
  UserLessonKey,
} from "~/utils/shared.server";
import type { Progress } from "@prisma/client";

export async function loadProgress(userId: string) {
  const progresses = await prisma.progress.findMany({
    where: { userId },
  });
  return {
    userId,
    completed: progresses
      .filter((p) => p.completedAt !== null)
      .map((p) => p.lessonId),
  };
}

export async function markLessonCompleted(userId: string, lessonId: string) {
  return prisma.progress.upsert({
    where: {
      userId_lessonId: { userId, lessonId },
    },
    create: {
      userId,
      lessonId,
      completedAt: new Date(),
    },
    update: {
      completedAt: {
        set: new Date(),
      },
    },
  });
}

function buildProgressWhereKey(key: UserLessonKey) {
  return { userId_lessonId: key };
}

async function findProgressByKey(key: UserLessonKey): Promise<Progress | null> {
  return prisma.progress.findUnique({
    where: buildProgressWhereKey(key),
  });
}

export async function markLessonCompletedIdempotent(
  userId: string,
  lessonId: string
) {
  const key: UserLessonKey = { userId, lessonId };

  return executeIdempotentOperation(
    () => findProgressByKey(key),
    (existing) => isProgressCompleted(existing),
    () =>
      prisma.progress.upsert({
        where: buildProgressWhereKey(key),
        create: {
          userId,
          lessonId,
          completedAt: new Date(),
        },
        update: {
          completedAt: new Date(),
        },
      })
  );
}

export async function upsertProgressWithOptimisticLock(
  userId: string,
  lessonId: string,
  markAsCompleted: boolean = false
) {
  const key: UserLessonKey = { userId, lessonId };

  if (!markAsCompleted) {
    return executeIdempotentOperation(
      () => findProgressByKey(key),
      (existing) => existing !== null,
      () =>
        prisma.progress.upsert({
          where: buildProgressWhereKey(key),
          create: {
            userId,
            lessonId,
            completedAt: null,
          },
          update: {},
        })
    );
  }

  return executeIdempotentOperation(
    () => findProgressByKey(key),
    (existing) => isProgressCompleted(existing),
    () =>
      prisma.progress.upsert({
        where: buildProgressWhereKey(key),
        create: {
          userId,
          lessonId,
          completedAt: new Date(),
        },
        update: {
          completedAt: new Date(),
          version: {
            increment: 1,
          },
        },
      })
  );
}

export { isProgressCompleted };
