import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function loadProgress(userId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }

  try {
    const progresses = await prisma.lessonProgress.findMany({
      where: { userId },
      include: {
        lesson: {
          include: {
            chapter: {
              include: {
                course: true
              }
            }
          }
        }
      }
    });

    const completedLessonIds = progresses
      .filter(p => p.completedAt !== null)
      .map(p => p.lessonId);

    return {
      userId,
      completed: completedLessonIds,
      progresses
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`加载学习进度失败: ${error.message}`);
    }
    throw new Error("加载学习进度时发生未知错误");
  }
}

export async function markLessonComplete(userId: string, lessonId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!lessonId) {
    throw new Error("课时ID不能为空");
  }

  try {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId }
    });

    if (!lesson) {
      throw new Error(`课时不存在: ${lessonId}`);
    }

    const progress = await prisma.lessonProgress.upsert({
      where: {
        userId_lessonId: {
          userId,
          lessonId
        }
      },
      update: {
        completedAt: new Date()
      },
      create: {
        userId,
        lessonId,
        completedAt: new Date()
      }
    });

    return progress;
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("课时不存在")) {
        throw error;
      }
      throw new Error(`标记课时完成失败: ${error.message}`);
    }
    throw new Error("标记课时完成时发生未知错误");
  }
}

export async function checkChapterProgress(userId: string, chapterId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!chapterId) {
    throw new Error("章节ID不能为空");
  }

  try {
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      include: {
        lessons: true,
        quiz: true
      }
    });

    if (!chapter) {
      throw new Error(`章节不存在: ${chapterId}`);
    }

    const totalLessons = chapter.lessons.length;
    const completedLessons = await prisma.lessonProgress.count({
      where: {
        userId,
        lessonId: {
          in: chapter.lessons.map(l => l.id)
        },
        completedAt: {
          not: null
        }
      }
    });

    let quizPassed = false;
    if (chapter.quiz) {
      const latestQuizResult = await prisma.quizResult.findFirst({
        where: {
          userId,
          quizId: chapter.quiz.id
        },
        orderBy: {
          attemptNumber: "desc"
        }
      });
      quizPassed = latestQuizResult?.isPassed || false;
    }

    const progress = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;
    const isComplete = progress === 100 && (!chapter.quiz || quizPassed);

    return {
      chapterId,
      totalLessons,
      completedLessons,
      progress,
      quizPassed,
      isComplete
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("章节不存在")) {
        throw error;
      }
      throw new Error(`检查章节进度失败: ${error.message}`);
    }
    throw new Error("检查章节进度时发生未知错误");
  }
}

export async function checkCourseProgress(userId: string, courseId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!courseId) {
    throw new Error("课程ID不能为空");
  }

  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        chapters: {
          include: {
            lessons: true,
            quiz: true
          }
        }
      }
    });

    if (!course) {
      throw new Error(`课程不存在: ${courseId}`);
    }

    const allLessonIds = course.chapters.flatMap(chapter => 
      chapter.lessons.map(lesson => lesson.id)
    );

    const completedLessonIds = await prisma.lessonProgress.findMany({
      where: {
        userId,
        lessonId: {
          in: allLessonIds
        },
        completedAt: {
          not: null
        }
      },
      select: {
        lessonId: true
      }
    });

    const totalLessons = allLessonIds.length;
    const completedLessons = completedLessonIds.length;

    const allQuizIds = course.chapters
      .filter(chapter => chapter.quiz)
      .map(chapter => chapter.quiz!.id);

    const passedQuizzes = await Promise.all(
      allQuizIds.map(async (quizId) => {
        const latestResult = await prisma.quizResult.findFirst({
          where: {
            userId,
            quizId
          },
          orderBy: {
            attemptNumber: "desc"
          }
        });
        return latestResult?.isPassed || false;
      })
    );

    const totalQuizzes = allQuizIds.length;
    const passedQuizCount = passedQuizzes.filter(p => p).length;

    const lessonProgress = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;
    const quizProgress = totalQuizzes > 0 ? (passedQuizCount / totalQuizzes) * 100 : 0;
    
    const overallProgress = totalQuizzes > 0 
      ? (lessonProgress + quizProgress) / 2 
      : lessonProgress;

    const isComplete = lessonProgress === 100 && (totalQuizzes === 0 || quizProgress === 100);

    return {
      courseId,
      totalLessons,
      completedLessons,
      lessonProgress,
      totalQuizzes,
      passedQuizCount,
      quizProgress,
      overallProgress,
      isComplete
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("课程不存在")) {
        throw error;
      }
      throw new Error(`检查课程进度失败: ${error.message}`);
    }
    throw new Error("检查课程进度时发生未知错误");
  }
}
