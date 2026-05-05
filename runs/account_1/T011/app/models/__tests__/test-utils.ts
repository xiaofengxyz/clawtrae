import { PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, beforeAll, afterAll } from "vitest";

export const prisma = new PrismaClient();

export async function connectDatabase() {
  try {
    await prisma.$connect();
  } catch (error) {
    console.warn("无法连接到数据库。请确保 DATABASE_URL 环境变量已正确设置，并且 PostgreSQL 数据库正在运行。");
    console.warn("测试需要一个可用的 PostgreSQL 数据库连接。");
    throw error;
  }
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
}

export async function createTestUser(overrides: Record<string, unknown> = {}) {
  return prisma.user.create({
    data: {
      email: `test-${Date.now()}-${Math.random().toString(36).substring(2)}@example.com`,
      name: "Test User",
      ...overrides
    }
  });
}

export async function createTestCourse(overrides: Record<string, unknown> = {}) {
  return prisma.course.create({
    data: {
      title: "Test Course",
      description: "Test Course Description",
      ...overrides
    }
  });
}

export async function createTestChapter(courseId: string, overrides: Record<string, unknown> = {}) {
  return prisma.chapter.create({
    data: {
      title: "Test Chapter",
      order: 1,
      courseId,
      ...overrides
    }
  });
}

export async function createTestLesson(chapterId: string, overrides: Record<string, unknown> = {}) {
  return prisma.lesson.create({
    data: {
      title: "Test Lesson",
      content: "Test Lesson Content",
      order: 1,
      chapterId,
      ...overrides
    }
  });
}

export async function createTestQuiz(chapterId: string, overrides: Record<string, unknown> = {}) {
  return prisma.quiz.create({
    data: {
      title: "Test Quiz",
      chapterId,
      maxAttempts: 3,
      passingScore: 70,
      ...overrides
    }
  });
}

export async function createTestQuizQuestion(quizId: string, questionData: {
  questionText: string;
  options: Array<{ optionText: string; isCorrect: boolean }>;
}) {
  const question = await prisma.quizQuestion.create({
    data: {
      quizId,
      questionText: questionData.questionText,
      order: 1
    }
  });

  const options = await Promise.all(
    questionData.options.map((option, index) =>
      prisma.quizOption.create({
        data: {
          questionId: question.id,
          optionText: option.optionText,
          isCorrect: option.isCorrect,
          order: index + 1
        }
      })
    )
  );

  return { question, options };
}

export async function createCompleteTestData() {
  const user = await createTestUser();
  const course = await createTestCourse();
  const chapter = await createTestChapter(course.id);
  const lesson = await createTestLesson(chapter.id);
  const quiz = await createTestQuiz(chapter.id);

  const { question, options } = await createTestQuizQuestion(quiz.id, {
    questionText: "What is 2 + 2?",
    options: [
      { optionText: "3", isCorrect: false },
      { optionText: "4", isCorrect: true },
      { optionText: "5", isCorrect: false },
      { optionText: "6", isCorrect: false }
    ]
  });

  return {
    user,
    course,
    chapter,
    lesson,
    quiz,
    question,
    options
  };
}

export async function clearDatabase() {
  await prisma.userAnswer.deleteMany();
  await prisma.quizResult.deleteMany();
  await prisma.quizOption.deleteMany();
  await prisma.quizQuestion.deleteMany();
  await prisma.quiz.deleteMany();
  await prisma.lessonProgress.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.chapter.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.user.deleteMany();
  await prisma.course.deleteMany();
}

export function setupDatabaseTest() {
  beforeEach(async () => {
    await clearDatabase();
  });

  afterEach(async () => {
    await clearDatabase();
  });
}
