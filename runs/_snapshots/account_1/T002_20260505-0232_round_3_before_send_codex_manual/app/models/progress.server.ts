import { prisma } from "~/utils/db.server";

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

export async function markLessonCompletedIdempotent(
  userId: string,
  lessonId: string
) {
  const existing = await prisma.progress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
  });

  if (existing && existing.completedAt !== null) {
    return existing;
  }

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
      completedAt: existing?.completedAt ?? new Date(),
    },
  });
}

export async function upsertProgressWithOptimisticLock(
  userId: string,
  lessonId: string,
  markAsCompleted: boolean = false
) {
  if (!markAsCompleted) {
    const existing = await prisma.progress.findUnique({
      where: {
        userId_lessonId: { userId, lessonId },
      },
    });
    if (existing) {
      return existing;
    }
    return prisma.progress.upsert({
      where: {
        userId_lessonId: { userId, lessonId },
      },
      create: {
        userId,
        lessonId,
        completedAt: null,
      },
      update: {},
    });
  }

  const existing = await prisma.progress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
  });

  if (existing && existing.completedAt !== null) {
    return existing;
  }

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
      completedAt: new Date(),
      version: {
        increment: 1,
      },
    },
  });
}
