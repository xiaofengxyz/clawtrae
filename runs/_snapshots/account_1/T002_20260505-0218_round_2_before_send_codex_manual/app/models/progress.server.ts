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
  const existing = await prisma.progress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
  });

  if (!existing) {
    return prisma.progress.create({
      data: {
        userId,
        lessonId,
        completedAt: markAsCompleted ? new Date() : null,
      },
    });
  }

  if (!markAsCompleted) {
    return existing;
  }

  if (existing.completedAt !== null) {
    return existing;
  }

  return prisma.progress.update({
    where: {
      userId_lessonId: { userId, lessonId },
      version: existing.version,
    },
    data: {
      completedAt: new Date(),
      version: existing.version + 1,
    },
  });
}
