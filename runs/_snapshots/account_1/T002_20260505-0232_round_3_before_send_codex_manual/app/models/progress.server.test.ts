import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  markLessonCompletedIdempotent,
  upsertProgressWithOptimisticLock,
  loadProgress,
} from "~/models/progress.server";
import {
  submitQuizResult,
  submitQuizResultWithOptimisticLock,
  getQuizResult,
} from "~/models/quizResult.server";
import { prisma } from "~/utils/db.server";

vi.mock("~/utils/db.server", () => ({
  prisma: {
    progress: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    quizResult: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

describe("progress.server.ts - 幂等性测试", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("loadProgress", () => {
    it("应该只返回已完成的章节", async () => {
      const mockProgresses = [
        {
          id: "1",
          userId: "user-1",
          lessonId: "lesson-1",
          completedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          version: 1,
        },
        {
          id: "2",
          userId: "user-1",
          lessonId: "lesson-2",
          completedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          version: 1,
        },
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(mockProgresses);

      const result = await loadProgress("user-1");

      expect(result.userId).toBe("user-1");
      expect(result.completed).toEqual(["lesson-1"]);
      expect(prisma.progress.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
      });
    });
  });

  describe("markLessonCompletedIdempotent", () => {
    it("当章节已完成时，不执行更新，直接返回现有记录", async () => {
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date("2024-01-01"),
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
      expect(prisma.progress.findUnique).toHaveBeenCalledWith({
        where: { userId_lessonId: { userId: "user-1", lessonId: "lesson-1" } },
      });
    });

    it("当章节未完成时，执行upsert并设置completedAt", async () => {
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      const updatedProgress = {
        ...existingProgress,
        completedAt: new Date(),
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);
      vi.mocked(prisma.progress.upsert).mockResolvedValue(updatedProgress);

      const result = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(result.completedAt).not.toBeNull();
      expect(prisma.progress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_lessonId: { userId: "user-1", lessonId: "lesson-1" } },
          update: expect.objectContaining({
            completedAt: expect.any(Date),
          }),
        })
      );
    });

    it("当章节不存在时，创建新记录", async () => {
      const newProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.progress.upsert).mockResolvedValue(newProgress);

      const result = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(result).toEqual(newProgress);
      expect(prisma.progress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            userId: "user-1",
            lessonId: "lesson-1",
            completedAt: expect.any(Date),
          }),
        })
      );
    });
  });

  describe("upsertProgressWithOptimisticLock", () => {
    it("当markAsCompleted为false时，不修改进度", async () => {
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        false
      );

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.update).not.toHaveBeenCalled();
    });

    it("当章节已完成时，不重复更新", async () => {
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date("2024-01-01"),
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        true
      );

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.update).not.toHaveBeenCalled();
    });

    it("使用乐观锁更新进度，版本号递增", async () => {
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      const updatedProgress = {
        ...existingProgress,
        completedAt: new Date(),
        version: 2,
      };

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);
      vi.mocked(prisma.progress.update).mockResolvedValue(updatedProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        true
      );

      expect(result.version).toBe(2);
      expect(prisma.progress.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_lessonId: { userId: "user-1", lessonId: "lesson-1" },
            version: 1,
          },
          data: {
            completedAt: expect.any(Date),
            version: 2,
          },
        })
      );
    });
  });
});

describe("quizResult.server.ts - 并发测试", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("submitQuizResult", () => {
    it("首次提交时创建记录，attemptCount为1", async () => {
      const newQuizResult = {
        id: "1",
        userId: "user-1",
        quizId: "quiz-1",
        attemptCount: 1,
        score: 90,
        passed: true,
        submittedAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.quizResult.upsert).mockResolvedValue(newQuizResult);

      const result = await submitQuizResult("user-1", "quiz-1", 90, true);

      expect(result.attemptCount).toBe(1);
      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            userId: "user-1",
            quizId: "quiz-1",
            attemptCount: 1,
            score: 90,
            passed: true,
          }),
        })
      );
    });

    it("重复提交时使用原子递增，不依赖先读后写", async () => {
      const updatedQuizResult = {
        id: "1",
        userId: "user-1",
        quizId: "quiz-1",
        attemptCount: 3,
        score: 95,
        passed: true,
        submittedAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      };

      vi.mocked(prisma.quizResult.upsert).mockResolvedValue(updatedQuizResult);

      const result = await submitQuizResult("user-1", "quiz-1", 95, true);

      expect(result.attemptCount).toBe(3);
      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            attemptCount: {
              increment: 1,
            },
          }),
        })
      );
    });
  });

  describe("并发场景验证", () => {
    it("原子递增操作在数据库层面保证并发安全", async () => {
      const concurrentCount = 5;
      let callCount = 0;

      vi.mocked(prisma.quizResult.upsert).mockImplementation(async () => {
        callCount++;
        return {
          id: "1",
          userId: "user-1",
          quizId: "quiz-1",
          attemptCount: callCount,
          score: 90,
          passed: true,
          submittedAt: new Date(),
          updatedAt: new Date(),
          version: 1,
        };
      });

      const promises = Array(concurrentCount)
        .fill(null)
        .map(() => submitQuizResult("user-1", "quiz-1", 90, true));

      const results = await Promise.all(promises);

      expect(prisma.quizResult.upsert).toHaveBeenCalledTimes(concurrentCount);
      
      results.forEach((result) => {
        expect(result).toHaveProperty("attemptCount");
      });
    });

    it("乐观锁模式在并发冲突时会重试", async () => {
      let retryCount = 0;
      
      vi.mocked(prisma.quizResult.findUnique).mockResolvedValue({
        id: "1",
        userId: "user-1",
        quizId: "quiz-1",
        attemptCount: 1,
        score: 90,
        passed: true,
        submittedAt: new Date(),
        updatedAt: new Date(),
        version: 1,
      });

      vi.mocked(prisma.quizResult.update).mockImplementation(async () => {
        retryCount++;
        if (retryCount < 3) {
          throw new Error("Optimistic lock failure");
        }
        return {
          id: "1",
          userId: "user-1",
          quizId: "quiz-1",
          attemptCount: 2,
          score: 95,
          passed: true,
          submittedAt: new Date(),
          updatedAt: new Date(),
          version: 2,
        };
      });

      const result = await submitQuizResultWithOptimisticLock(
        "user-1",
        "quiz-1",
        95,
        true
      );

      expect(retryCount).toBe(3);
      expect(result.attemptCount).toBe(2);
      expect(result.version).toBe(2);
    });
  });
});
