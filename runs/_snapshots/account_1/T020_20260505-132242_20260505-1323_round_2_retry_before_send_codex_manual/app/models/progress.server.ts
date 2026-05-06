import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function loadProgress(userId: string) {
  const progressRecords = await prisma.progress.findMany({
    where: { userId },
    include: { lesson: true },
  });

  return {
    userId,
    completed: progressRecords
      .filter((p) => p.completedAt !== null)
      .map((p) => ({
        lessonId: p.lessonId,
        completedAt: p.completedAt,
        lastOpenedAt: p.lastOpenedAt,
      })),
    inProgress: progressRecords
      .filter((p) => p.completedAt === null)
      .map((p) => ({
        lessonId: p.lessonId,
        lastOpenedAt: p.lastOpenedAt,
      })),
  };
}

export async function openLesson(userId: string, lessonId: string) {
  return prisma.progress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: {
      userId,
      lessonId,
      lastOpenedAt: new Date(),
    },
    update: {
      lastOpenedAt: new Date(),
    },
  });
}

export async function completeLesson(userId: string, lessonId: string) {
  const existing = await prisma.progress.findUnique({
    where: { userId_lessonId: { userId, lessonId } },
  });

  if (existing && existing.completedAt) {
    return existing;
  }

  return prisma.progress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: {
      userId,
      lessonId,
      completedAt: new Date(),
      lastOpenedAt: new Date(),
    },
    update: {
      completedAt: new Date(),
    },
  });
}
