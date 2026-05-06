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

  describe("submitQuizResult", () => {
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
});