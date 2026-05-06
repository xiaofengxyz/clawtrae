import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("@prisma/client", () => {
  const mockPrisma = {
    progress: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(() => mockPrisma) };
});

const prisma = new PrismaClient();

describe("progress.server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("openLesson", () => {
    it("不应该修改已完成的进度状态", async () => {
      const { openLesson } = await import("./progress.server");
      
      const mockProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date("2024-01-01"),
        lastOpenedAt: new Date("2024-01-01"),
      };

      (prisma.progress.upsert as any).mockResolvedValue(mockProgress);

      const result = await openLesson("user-1", "lesson-1");

      expect(prisma.progress.upsert).toHaveBeenCalledWith({
        where: { userId_lessonId: { userId: "user-1", lessonId: "lesson-1" } },
        create: expect.objectContaining({
          userId: "user-1",
          lessonId: "lesson-1",
          lastOpenedAt: expect.any(Date),
        }),
        update: {
          lastOpenedAt: expect.any(Date),
        },
      });

      expect(result.completedAt).not.toBeNull();
    });

    it("幂等性：多次调用 openLesson 应该产生一致的结果", async () => {
      const { openLesson } = await import("./progress.server");
      
      const mockProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        lastOpenedAt: new Date("2024-01-01"),
      };

      (prisma.progress.upsert as any).mockResolvedValue(mockProgress);

      const result1 = await openLesson("user-1", "lesson-1");
      const result2 = await openLesson("user-1", "lesson-1");
      const result3 = await openLesson("user-1", "lesson-1");

      expect(prisma.progress.upsert).toHaveBeenCalledTimes(3);
      expect(result1.completedAt).toBeNull();
      expect(result2.completedAt).toBeNull();
      expect(result3.completedAt).toBeNull();
    });
  });

  describe("completeLesson 幂等性测试", () => {
    it("已完成的章节再次调用不应该修改 completedAt", async () => {
      const { completeLesson } = await import("./progress.server");
      
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date("2024-01-01"),
        lastOpenedAt: new Date("2024-01-01"),
      };

      (prisma.progress.findUnique as any).mockResolvedValue(existingProgress);

      const result = await completeLesson("user-1", "lesson-1");

      expect(prisma.progress.findUnique).toHaveBeenCalled();
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
      expect(result).toEqual(existingProgress);
    });

    it("幂等性：多次调用 completeLesson 对已完成章节应该返回相同结果", async () => {
      const { completeLesson } = await import("./progress.server");
      
      const existingProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: new Date("2024-01-01T10:00:00Z"),
        lastOpenedAt: new Date("2024-01-01"),
      };

      (prisma.progress.findUnique as any).mockResolvedValue(existingProgress);

      const result1 = await completeLesson("user-1", "lesson-1");
      const result2 = await completeLesson("user-1", "lesson-1");
      const result3 = await completeLesson("user-1", "lesson-1");

      expect(prisma.progress.findUnique).toHaveBeenCalledTimes(3);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
      
      expect(result1.completedAt?.getTime()).toBe(existingProgress.completedAt.getTime());
      expect(result2.completedAt?.getTime()).toBe(existingProgress.completedAt.getTime());
      expect(result3.completedAt?.getTime()).toBe(existingProgress.completedAt.getTime());
    });

    it("未完成的章节应该设置 completedAt", async () => {
      const { completeLesson } = await import("./progress.server");
      
      const inProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        lastOpenedAt: new Date("2024-01-01"),
      };

      const completedProgress = {
        ...inProgress,
        completedAt: new Date(),
      };

      (prisma.progress.findUnique as any).mockResolvedValue(inProgress);
      (prisma.progress.upsert as any).mockResolvedValue(completedProgress);

      const result = await completeLesson("user-1", "lesson-1");

      expect(prisma.progress.upsert).toHaveBeenCalled();
      expect(result.completedAt).not.toBeNull();
    });
  });

  describe("completeLesson 并发场景测试", () => {
    it("并发调用时，第一次完成后后续调用应该返回已完成状态", async () => {
      const { completeLesson } = await import("./progress.server");
      
      const inProgress = {
        id: "1",
        userId: "user-1",
        lessonId: "lesson-1",
        completedAt: null,
        lastOpenedAt: new Date("2024-01-01"),
      };

      const completedProgress = {
        ...inProgress,
        completedAt: new Date("2024-01-01T12:00:00Z"),
      };

      let callCount = 0;
      (prisma.progress.findUnique as any).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve(inProgress);
        }
        return Promise.resolve(completedProgress);
      });

      (prisma.progress.upsert as any).mockResolvedValue(completedProgress);

      const result1 = await completeLesson("user-1", "lesson-1");
      const result2 = await completeLesson("user-1", "lesson-1");

      expect(result1.completedAt).not.toBeNull();
      expect(result2.completedAt).not.toBeNull();
    });
  });

  describe("边界情况测试", () => {
    it("userId 为空字符串时应该正确处理", async () => {
      const { completeLesson, openLesson, loadProgress } = await import("./progress.server");
      
      (prisma.progress.findMany as any).mockResolvedValue([]);
      
      const progressResult = await loadProgress("");
      expect(progressResult.userId).toBe("");
      
      (prisma.progress.findUnique as any).mockResolvedValue(null);
      (prisma.progress.upsert as any).mockResolvedValue({
        id: "1",
        userId: "",
        lessonId: "lesson-1",
        completedAt: new Date(),
        lastOpenedAt: new Date(),
      });

      await expect(completeLesson("", "lesson-1")).resolves.toBeDefined();
      await expect(openLesson("", "lesson-1")).resolves.toBeDefined();
    });

    it("lessonId 为空字符串时应该正确处理", async () => {
      const { completeLesson, openLesson } = await import("./progress.server");
      
      (prisma.progress.findUnique as any).mockResolvedValue(null);
      (prisma.progress.upsert as any).mockResolvedValue({
        id: "1",
        userId: "user-1",
        lessonId: "",
        completedAt: new Date(),
        lastOpenedAt: new Date(),
      });

      await expect(completeLesson("user-1", "")).resolves.toBeDefined();
      await expect(openLesson("user-1", "")).resolves.toBeDefined();
    });

    it("loadProgress 应该正确处理空进度列表", async () => {
      const { loadProgress } = await import("./progress.server");
      
      (prisma.progress.findMany as any).mockResolvedValue([]);
      
      const result = await loadProgress("user-1");
      
      expect(result.userId).toBe("user-1");
      expect(result.completed).toEqual([]);
      expect(result.inProgress).toEqual([]);
    });

    it("loadProgress 应该正确区分已完成和进行中的进度", async () => {
      const { loadProgress } = await import("./progress.server");
      
      const mockProgressRecords = [
        {
          id: "1",
          userId: "user-1",
          lessonId: "lesson-1",
          completedAt: new Date("2024-01-01"),
          lastOpenedAt: new Date("2024-01-01"),
          lesson: { id: "lesson-1", title: "Lesson 1" },
        },
        {
          id: "2",
          userId: "user-1",
          lessonId: "lesson-2",
          completedAt: null,
          lastOpenedAt: new Date("2024-01-02"),
          lesson: { id: "lesson-2", title: "Lesson 2" },
        },
        {
          id: "3",
          userId: "user-1",
          lessonId: "lesson-3",
          completedAt: new Date("2024-01-03"),
          lastOpenedAt: new Date("2024-01-03"),
          lesson: { id: "lesson-3", title: "Lesson 3" },
        },
      ];

      (prisma.progress.findMany as any).mockResolvedValue(mockProgressRecords);
      
      const result = await loadProgress("user-1");
      
      expect(result.completed.length).toBe(2);
      expect(result.inProgress.length).toBe(1);
      expect(result.completed.map(p => p.lessonId)).toContain("lesson-1");
      expect(result.completed.map(p => p.lessonId)).toContain("lesson-3");
      expect(result.inProgress.map(p => p.lessonId)).toContain("lesson-2");
    });
  });
});