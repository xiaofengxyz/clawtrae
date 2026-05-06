import { describe, it, expect, vi, beforeEach } from "vitest";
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
  });

  describe("completeLesson", () => {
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
});