import { describe, it, expect } from "vitest";
import {
  setupDatabaseTest,
  createTestUser,
  createTestCourse,
  createTestChapter,
  createTestQuiz,
  createTestQuizQuestion,
  prisma
} from "./test-utils";
import {
  checkQuizAvailability,
  submitQuiz,
  getQuizResults
} from "../quiz.server";

describe("测验模块测试", () => {
  setupDatabaseTest();

  describe("submitQuiz - 并发测试", () => {
    it("通过测验后再次尝试应该被拒绝", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 3, passingScore: 70 });
      
      const { question, options } = await createTestQuizQuestion(quiz.id, {
        questionText: "What is 2 + 2?",
        options: [
          { optionText: "3", isCorrect: false },
          { optionText: "4", isCorrect: true },
          { optionText: "5", isCorrect: false },
          { optionText: "6", isCorrect: false }
        ]
      });

      const correctOption = options.find(o => o.isCorrect)!;

      const firstResult = await submitQuiz(user.id, quiz.id, [
        { questionId: question.id, selectedOptionId: correctOption.id }
      ]);

      expect(firstResult.isPassed).toBe(true);
      expect(firstResult.score).toBe(100);

      await expect(
        submitQuiz(user.id, quiz.id, [
          { questionId: question.id, selectedOptionId: correctOption.id }
        ])
      ).rejects.toThrow("您已通过该测验");
    });

    it("超过最大尝试次数后应该被拒绝", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 2, passingScore: 100 });
      
      const { question, options } = await createTestQuizQuestion(quiz.id, {
        questionText: "What is 2 + 2?",
        options: [
          { optionText: "3", isCorrect: false },
          { optionText: "4", isCorrect: true },
          { optionText: "5", isCorrect: false },
          { optionText: "6", isCorrect: false }
        ]
      });

      const wrongOption = options.find(o => !o.isCorrect)!;

      await submitQuiz(user.id, quiz.id, [
        { questionId: question.id, selectedOptionId: wrongOption.id }
      ]);

      await submitQuiz(user.id, quiz.id, [
        { questionId: question.id, selectedOptionId: wrongOption.id }
      ]);

      await expect(
        submitQuiz(user.id, quiz.id, [
          { questionId: question.id, selectedOptionId: wrongOption.id }
        ])
      ).rejects.toThrow("已达到最大尝试次数");
    });

    it("并发提交测验应该保持数据一致性", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 3, passingScore: 70 });
      
      const { question, options } = await createTestQuizQuestion(quiz.id, {
        questionText: "What is 2 + 2?",
        options: [
          { optionText: "3", isCorrect: false },
          { optionText: "4", isCorrect: true },
          { optionText: "5", isCorrect: false },
          { optionText: "6", isCorrect: false }
        ]
      });

      const correctOption = options.find(o => o.isCorrect)!;

      const promises = Array(5)
        .fill(null)
        .map(() => 
          submitQuiz(user.id, quiz.id, [
            { questionId: question.id, selectedOptionId: correctOption.id }
          ])
        );

      const results = await Promise.allSettled(promises);

      const fulfilledCount = results.filter(r => r.status === "fulfilled").length;
      const rejectedCount = results.filter(r => r.status === "rejected").length;

      expect(fulfilledCount).toBeGreaterThanOrEqual(1);
      expect(rejectedCount).toBeGreaterThanOrEqual(0);

      const resultCount = await prisma.quizResult.count({
        where: { userId: user.id, quizId: quiz.id }
      });

      expect(resultCount).toBeLessThanOrEqual(3);
      expect(resultCount).toBeGreaterThanOrEqual(1);

      const passedResults = await prisma.quizResult.count({
        where: { userId: user.id, quizId: quiz.id, isPassed: true }
      });

      expect(passedResults).toBeLessThanOrEqual(1);
    });

    it("并发提交失败的测验应该正确计数", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 10, passingScore: 100 });
      
      const { question, options } = await createTestQuizQuestion(quiz.id, {
        questionText: "What is 2 + 2?",
        options: [
          { optionText: "3", isCorrect: false },
          { optionText: "4", isCorrect: true },
          { optionText: "5", isCorrect: false },
          { optionText: "6", isCorrect: false }
        ]
      });

      const wrongOption = options.find(o => !o.isCorrect)!;

      const promises = Array(5)
        .fill(null)
        .map(() => 
          submitQuiz(user.id, quiz.id, [
            { questionId: question.id, selectedOptionId: wrongOption.id }
          ])
        );

      const results = await Promise.allSettled(promises);

      const fulfilledCount = results.filter(r => r.status === "fulfilled").length;

      expect(fulfilledCount).toBe(5);

      const resultCount = await prisma.quizResult.count({
        where: { userId: user.id, quizId: quiz.id }
      });

      expect(resultCount).toBe(5);

      const attemptNumbers = await prisma.quizResult.findMany({
        where: { userId: user.id, quizId: quiz.id },
        select: { attemptNumber: true },
        orderBy: { attemptNumber: "asc" }
      });

      const numbers = attemptNumbers.map(a => a.attemptNumber);
      expect(numbers).toEqual([1, 2, 3, 4, 5]);
    });
  });

  describe("边界条件测试", () => {
    it("空用户ID应该抛出错误", async () => {
      await expect(checkQuizAvailability("", "quiz-123")).rejects.toThrow("用户ID不能为空");
    });

    it("空测验ID应该抛出错误", async () => {
      await expect(checkQuizAvailability("user-123", "")).rejects.toThrow("测验ID不能为空");
    });

    it("不存在的测验应该抛出错误", async () => {
      const user = await createTestUser();
      await expect(checkQuizAvailability(user.id, "non-existent-quiz")).rejects.toThrow("测验不存在");
    });

    it("submitQuiz - 空用户ID应该抛出错误", async () => {
      await expect(submitQuiz("", "quiz-123", [])).rejects.toThrow("用户ID不能为空");
    });

    it("submitQuiz - 空答案应该抛出错误", async () => {
      await expect(submitQuiz("user-123", "quiz-123", [])).rejects.toThrow("答案不能为空");
    });

    it("submitQuiz - 缺少问题答案应该抛出错误", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id);
      
      const { question } = await createTestQuizQuestion(quiz.id, {
        questionText: "Test question",
        options: [
          { optionText: "A", isCorrect: false },
          { optionText: "B", isCorrect: true }
        ]
      });

      await expect(
        submitQuiz(user.id, quiz.id, [])
      ).rejects.toThrow("答案不能为空");
    });

    it("getQuizResults - 空用户ID应该抛出错误", async () => {
      await expect(getQuizResults("", "quiz-123")).rejects.toThrow("用户ID不能为空");
    });

    it("getQuizResults - 空测验ID应该抛出错误", async () => {
      await expect(getQuizResults("user-123", "")).rejects.toThrow("测验ID不能为空");
    });
  });

  describe("checkQuizAvailability 测试", () => {
    it("新用户应该可以尝试测验", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 3 });

      const availability = await checkQuizAvailability(user.id, quiz.id);

      expect(availability.canAttempt).toBe(true);
      expect(availability.attemptCount).toBe(0);
      expect(availability.remainingAttempts).toBe(3);
    });

    it("通过测验后应该不能再尝试", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const quiz = await createTestQuiz(chapter.id, { maxAttempts: 3, passingScore: 70 });
      
      const { question, options } = await createTestQuizQuestion(quiz.id, {
        questionText: "Test question",
        options: [
          { optionText: "Wrong", isCorrect: false },
          { optionText: "Right", isCorrect: true }
        ]
      });

      const correctOption = options.find(o => o.isCorrect)!;

      await submitQuiz(user.id, quiz.id, [
        { questionId: question.id, selectedOptionId: correctOption.id }
      ]);

      const availability = await checkQuizAvailability(user.id, quiz.id);

      expect(availability.hasPassed).toBe(true);
      expect(availability.canAttempt).toBe(false);
      expect(availability.reason).toBe("您已通过该测验，无需再次尝试");
    });
  });
});
