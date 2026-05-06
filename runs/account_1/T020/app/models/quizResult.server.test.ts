import { describe, it, expect, vi, beforeEach } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("@prisma/client", () => {
  const mockPrisma = {
    quizResult: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(() => mockPrisma) };
});

const prisma = new PrismaClient();

describe("quizResult.server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("submitQuizResult 基本功能", () => {
    it("首次提交应该设置 attemptCount 为 1", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 80,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      const result = await submitQuizResult("user-1", "quiz-1", 80, 100, true);

      expect(prisma.quizResult.upsert).toHaveBeenCalledWith({
        where: { quizId_userId: { quizId: "quiz-1", userId: "user-1" } },
        create: expect.objectContaining({
          quizId: "quiz-1",
          userId: "user-1",
          score: 80,
          totalPoints: 100,
          attemptCount: 1,
          isPassed: true,
          submittedAt: expect.any(Date),
        }),
        update: expect.objectContaining({
          score: 80,
          totalPoints: 100,
          isPassed: true,
          submittedAt: expect.any(Date),
          attemptCount: { increment: 1 },
        }),
      });

      expect(result.attemptCount).toBe(1);
    });

    it("使用原子递增操作防止并发问题", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 90,
        totalPoints: 100,
        attemptCount: 2,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      const result = await submitQuizResult("user-1", "quiz-1", 90, 100, true);

      const upsertCall = (prisma.quizResult.upsert as any).mock.calls[0][0];
      expect(upsertCall.update.attemptCount).toEqual({ increment: 1 });

      expect(result.attemptCount).toBe(2);
    });
  });

  describe("submitQuizResult 幂等性测试", () => {
    it("多次提交应该正确递增 attemptCount", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      let currentAttempt = 1;
      (prisma.quizResult.upsert as any).mockImplementation(() => {
        const result = {
          id: "1",
          quizId: "quiz-1",
          userId: "user-1",
          score: 80 + currentAttempt * 5,
          totalPoints: 100,
          attemptCount: currentAttempt,
          isPassed: true,
          submittedAt: new Date(),
        };
        currentAttempt++;
        return Promise.resolve(result);
      });

      const result1 = await submitQuizResult("user-1", "quiz-1", 85, 100, true);
      const result2 = await submitQuizResult("user-1", "quiz-1", 90, 100, true);
      const result3 = await submitQuizResult("user-1", "quiz-1", 95, 100, true);

      expect(prisma.quizResult.upsert).toHaveBeenCalledTimes(3);
      expect(result1.attemptCount).toBe(1);
      expect(result2.attemptCount).toBe(2);
      expect(result3.attemptCount).toBe(3);
    });

    it("更新时应该覆盖分数和通过状态", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const firstResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 60,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: false,
        submittedAt: new Date(),
      };

      const secondResult = {
        ...firstResult,
        score: 85,
        attemptCount: 2,
        isPassed: true,
      };

      (prisma.quizResult.upsert as any)
        .mockResolvedValueOnce(firstResult)
        .mockResolvedValueOnce(secondResult);

      const result1 = await submitQuizResult("user-1", "quiz-1", 60, 100, false);
      const result2 = await submitQuizResult("user-1", "quiz-1", 85, 100, true);

      expect(result1.isPassed).toBe(false);
      expect(result1.score).toBe(60);
      expect(result2.isPassed).toBe(true);
      expect(result2.score).toBe(85);
      expect(result2.attemptCount).toBe(2);
    });
  });

  describe("submitQuizResult 并发场景测试", () => {
    it("并发提交时应该使用数据库原子操作确保计数正确", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      let callCount = 0;
      const finalAttemptCount = 3;
      
      (prisma.quizResult.upsert as any).mockImplementation(() => {
        callCount++;
        return Promise.resolve({
          id: "1",
          quizId: "quiz-1",
          userId: "user-1",
          score: 80,
          totalPoints: 100,
          attemptCount: callCount,
          isPassed: true,
          submittedAt: new Date(),
        });
      });

      const promises = [
        submitQuizResult("user-1", "quiz-1", 80, 100, true),
        submitQuizResult("user-1", "quiz-1", 85, 100, true),
        submitQuizResult("user-1", "quiz-1", 90, 100, true),
      ];

      await Promise.all(promises);

      expect(prisma.quizResult.upsert).toHaveBeenCalledTimes(3);
      
      for (let i = 0; i < 3; i++) {
        const call = (prisma.quizResult.upsert as any).mock.calls[i][0];
        expect(call.update.attemptCount).toEqual({ increment: 1 });
      }
    });

    it("不同用户的并发提交应该互不影响", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      (prisma.quizResult.upsert as any).mockImplementation((args: any) => {
        return Promise.resolve({
          id: args.where.quizId_userId.userId + "-" + args.where.quizId_userId.quizId,
          quizId: args.where.quizId_userId.quizId,
          userId: args.where.quizId_userId.userId,
          score: args.create?.score || args.update?.score || 80,
          totalPoints: 100,
          attemptCount: 1,
          isPassed: true,
          submittedAt: new Date(),
        });
      });

      const promises = [
        submitQuizResult("user-1", "quiz-1", 80, 100, true),
        submitQuizResult("user-2", "quiz-1", 85, 100, true),
        submitQuizResult("user-1", "quiz-2", 90, 100, true),
      ];

      const results = await Promise.all(promises);

      expect(prisma.quizResult.upsert).toHaveBeenCalledTimes(3);
      expect(results[0].userId).toBe("user-1");
      expect(results[0].quizId).toBe("quiz-1");
      expect(results[1].userId).toBe("user-2");
      expect(results[1].quizId).toBe("quiz-1");
      expect(results[2].userId).toBe("user-1");
      expect(results[2].quizId).toBe("quiz-2");
    });
  });

  describe("submitQuizResult 边界情况测试", () => {
    it("分数为 0 时应该正确处理", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 0,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: false,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      const result = await submitQuizResult("user-1", "quiz-1", 0, 100, false);

      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            score: 0,
            isPassed: false,
          }),
          update: expect.objectContaining({
            score: 0,
            isPassed: false,
          }),
        })
      );

      expect(result.score).toBe(0);
      expect(result.isPassed).toBe(false);
    });

    it("满分时应该正确处理", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 100,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      const result = await submitQuizResult("user-1", "quiz-1", 100, 100, true);

      expect(result.score).toBe(100);
      expect(result.isPassed).toBe(true);
    });

    it("userId 为空字符串时应该正确处理", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "",
        score: 80,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      await expect(submitQuizResult("", "quiz-1", 80, 100, true)).resolves.toBeDefined();
    });

    it("quizId 为空字符串时应该正确处理", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "",
        userId: "user-1",
        score: 80,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      await expect(submitQuizResult("user-1", "", 80, 100, true)).resolves.toBeDefined();
    });

    it("分数为负数时应该正确传递", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: -10,
        totalPoints: 100,
        attemptCount: 1,
        isPassed: false,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      const result = await submitQuizResult("user-1", "quiz-1", -10, 100, false);

      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            score: -10,
          }),
          update: expect.objectContaining({
            score: -10,
          }),
        })
      );
    });

    it("totalPoints 为 0 时应该正确处理", async () => {
      const { submitQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 0,
        totalPoints: 0,
        attemptCount: 1,
        isPassed: false,
        submittedAt: new Date(),
      };

      (prisma.quizResult.upsert as any).mockResolvedValue(mockResult);

      await expect(submitQuizResult("user-1", "quiz-1", 0, 0, false)).resolves.toBeDefined();
    });
  });

  describe("getQuizResult 功能测试", () => {
    it("应该返回指定用户的测验结果", async () => {
      const { getQuizResult } = await import("./quizResult.server");
      
      const mockResult = {
        id: "1",
        quizId: "quiz-1",
        userId: "user-1",
        score: 80,
        totalPoints: 100,
        attemptCount: 2,
        isPassed: true,
        submittedAt: new Date(),
      };

      (prisma.quizResult.findUnique as any).mockResolvedValue(mockResult);

      const result = await getQuizResult("user-1", "quiz-1");

      expect(prisma.quizResult.findUnique).toHaveBeenCalledWith({
        where: { quizId_userId: { quizId: "quiz-1", userId: "user-1" } },
      });

      expect(result).toEqual(mockResult);
    });

    it("未找到结果时应该返回 null", async () => {
      const { getQuizResult } = await import("./quizResult.server");
      
      (prisma.quizResult.findUnique as any).mockResolvedValue(null);

      const result = await getQuizResult("user-1", "nonexistent-quiz");

      expect(result).toBeNull();
    });
  });

  describe("getUserQuizResults 功能测试", () => {
    it("应该返回用户的所有测验结果", async () => {
      const { getUserQuizResults } = await import("./quizResult.server");
      
      const mockResults = [
        {
          id: "1",
          quizId: "quiz-1",
          userId: "user-1",
          score: 80,
          totalPoints: 100,
          attemptCount: 1,
          isPassed: true,
          submittedAt: new Date(),
          quiz: { id: "quiz-1", title: "Quiz 1" },
        },
        {
          id: "2",
          quizId: "quiz-2",
          userId: "user-1",
          score: 60,
          totalPoints: 100,
          attemptCount: 2,
          isPassed: false,
          submittedAt: new Date(),
          quiz: { id: "quiz-2", title: "Quiz 2" },
        },
      ];

      (prisma.quizResult.findMany as any).mockResolvedValue(mockResults);

      const results = await getUserQuizResults("user-1");

      expect(prisma.quizResult.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
        include: { quiz: true },
      });

      expect(results.length).toBe(2);
      expect(results[0].quiz).toBeDefined();
      expect(results[1].quiz).toBeDefined();
    });

    it("用户没有测验结果时应该返回空数组", async () => {
      const { getUserQuizResults } = await import("./quizResult.server");
      
      (prisma.quizResult.findMany as any).mockResolvedValue([]);

      const results = await getUserQuizResults("new-user");

      expect(results).toEqual([]);
    });
  });
});