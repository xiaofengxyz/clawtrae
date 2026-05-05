import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  markLessonCompletedIdempotent,
  upsertProgressWithOptimisticLock,
  loadProgress,
  markLessonCompleted,
} from "~/models/progress.server";
import {
  submitQuizResult,
  submitQuizResultWithOptimisticLock,
  getQuizResult,
  getUserQuizResults,
  getOrCreateQuizResult,
} from "~/models/quizResult.server";
import {
  checkCertificateEligibility,
  issueCertificate,
  getCertificate,
  getUserCertificates,
  isCertificateIssued,
  type CertificateEligibilityCheck,
  type CourseCompletionConfig,
} from "~/models/certificate.server";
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
    certificate: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

function createMockProgress(overrides: Partial<{
  id: string;
  userId: string;
  lessonId: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}> = {}) {
  return {
    id: overrides.id ?? "progress-1",
    userId: overrides.userId ?? "user-1",
    lessonId: overrides.lessonId ?? "lesson-1",
    completedAt: overrides.completedAt ?? null,
    createdAt: overrides.createdAt ?? new Date(),
    updatedAt: overrides.updatedAt ?? new Date(),
    version: overrides.version ?? 1,
  };
}

function createMockQuizResult(overrides: Partial<{
  id: string;
  userId: string;
  quizId: string;
  attemptCount: number;
  score: number | null;
  passed: boolean | null;
  submittedAt: Date;
  updatedAt: Date;
  version: number;
}> = {}) {
  return {
    id: overrides.id ?? "quiz-result-1",
    userId: overrides.userId ?? "user-1",
    quizId: overrides.quizId ?? "quiz-1",
    attemptCount: overrides.attemptCount ?? 1,
    score: overrides.score ?? null,
    passed: overrides.passed ?? null,
    submittedAt: overrides.submittedAt ?? new Date(),
    updatedAt: overrides.updatedAt ?? new Date(),
    version: overrides.version ?? 1,
  };
}

function createMockCertificate(overrides: Partial<{
  id: string;
  userId: string;
  courseId: string;
  courseName: string | null;
  holderName: string | null;
  certificateNumber: string;
  issuedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}> = {}) {
  return {
    id: overrides.id ?? "cert-1",
    userId: overrides.userId ?? "user-1",
    courseId: overrides.courseId ?? "course-1",
    courseName: overrides.courseName ?? null,
    holderName: overrides.holderName ?? null,
    certificateNumber: overrides.certificateNumber ?? "CERT-TEST-001",
    issuedAt: overrides.issuedAt ?? new Date(),
    createdAt: overrides.createdAt ?? new Date(),
    updatedAt: overrides.updatedAt ?? new Date(),
    version: overrides.version ?? 1,
  };
}

describe("progress.server.ts - 幂等性测试", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("loadProgress", () => {
    it("应该只返回已完成的章节", async () => {
      const mockProgresses = [
        createMockProgress({ completedAt: new Date(), lessonId: "lesson-1" }),
        createMockProgress({ completedAt: null, lessonId: "lesson-2" }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(mockProgresses);

      const result = await loadProgress("user-1");

      expect(result.userId).toBe("user-1");
      expect(result.completed).toEqual(["lesson-1"]);
    });
  });

  describe("markLessonCompleted", () => {
    it("每次调用都更新 completedAt 时间", async () => {
      const updatedProgress = createMockProgress({
        completedAt: new Date(),
      });

      vi.mocked(prisma.progress.upsert).mockResolvedValue(updatedProgress);

      const result = await markLessonCompleted("user-1", "lesson-1");

      expect(result.completedAt).not.toBeNull();
      expect(prisma.progress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_lessonId: { userId: "user-1", lessonId: "lesson-1" } },
        })
      );
    });
  });

  describe("markLessonCompletedIdempotent - 幂等性核心测试", () => {
    it("当章节已完成时，不执行 upsert，直接返回现有记录", async () => {
      const existingProgress = createMockProgress({
        completedAt: new Date("2024-01-01"),
      });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
      expect(prisma.progress.findUnique).toHaveBeenCalledWith({
        where: { userId_lessonId: { userId: "user-1", lessonId: "lesson-1" } },
      });
    });

    it("当章节存在但未完成时，执行 upsert 并设置 completedAt", async () => {
      const existingProgress = createMockProgress({ completedAt: null });
      const updatedProgress = createMockProgress({ completedAt: new Date() });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);
      vi.mocked(prisma.progress.upsert).mockResolvedValue(updatedProgress);

      const result = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(result.completedAt).not.toBeNull();
      expect(prisma.progress.upsert).toHaveBeenCalled();
    });

    it("当章节不存在时，创建新记录", async () => {
      const newProgress = createMockProgress({ completedAt: new Date() });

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

    it("连续多次调用，只有第一次会执行写入操作", async () => {
      const existingProgress = createMockProgress({
        completedAt: new Date("2024-01-01"),
      });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const call1 = await markLessonCompletedIdempotent("user-1", "lesson-1");
      const call2 = await markLessonCompletedIdempotent("user-1", "lesson-1");
      const call3 = await markLessonCompletedIdempotent("user-1", "lesson-1");

      expect(call1).toEqual(existingProgress);
      expect(call2).toEqual(existingProgress);
      expect(call3).toEqual(existingProgress);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
    });
  });

  describe("upsertProgressWithOptimisticLock", () => {
    it("当 markAsCompleted 为 false 时，不修改已存在的记录", async () => {
      const existingProgress = createMockProgress({ completedAt: null });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        false
      );

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
    });

    it("当 markAsCompleted 为 false 且记录不存在时，创建新记录", async () => {
      const newProgress = createMockProgress({ completedAt: null });

      vi.mocked(prisma.progress.findUnique).mockResolvedValueOnce(null);
      vi.mocked(prisma.progress.upsert).mockResolvedValue(newProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        false
      );

      expect(result).toEqual(newProgress);
      expect(prisma.progress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            completedAt: null,
          }),
        })
      );
    });

    it("当章节已完成时，不重复更新", async () => {
      const existingProgress = createMockProgress({
        completedAt: new Date("2024-01-01"),
      });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        true
      );

      expect(result).toEqual(existingProgress);
      expect(prisma.progress.upsert).not.toHaveBeenCalled();
    });

    it("使用乐观锁更新进度，版本号递增", async () => {
      const existingProgress = createMockProgress({
        completedAt: null,
        version: 1,
      });
      const updatedProgress = createMockProgress({
        completedAt: new Date(),
        version: 2,
      });

      vi.mocked(prisma.progress.findUnique).mockResolvedValue(existingProgress);
      vi.mocked(prisma.progress.upsert).mockResolvedValue(updatedProgress);

      const result = await upsertProgressWithOptimisticLock(
        "user-1",
        "lesson-1",
        true
      );

      expect(result.version).toBe(2);
      expect(prisma.progress.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            version: { increment: 1 },
          }),
        })
      );
    });
  });
});

describe("quizResult.server.ts - 并发测试", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("submitQuizResult - 基础功能", () => {
    it("首次提交时创建记录，attemptCount 为 1", async () => {
      const newQuizResult = createMockQuizResult({
        attemptCount: 1,
        score: 90,
        passed: true,
      });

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
      const updatedQuizResult = createMockQuizResult({
        attemptCount: 3,
        score: 95,
        passed: true,
      });

      vi.mocked(prisma.quizResult.upsert).mockResolvedValue(updatedQuizResult);

      const result = await submitQuizResult("user-1", "quiz-1", 95, true);

      expect(result.attemptCount).toBe(3);
      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            attemptCount: { increment: 1 },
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
        return createMockQuizResult({
          attemptCount: callCount,
          score: 90,
          passed: true,
        });
      });

      const promises = Array(concurrentCount)
        .fill(null)
        .map(() => submitQuizResult("user-1", "quiz-1", 90, true));

      const results = await Promise.all(promises);

      expect(prisma.quizResult.upsert).toHaveBeenCalledTimes(concurrentCount);

      results.forEach((result) => {
        expect(result).toHaveProperty("attemptCount");
        expect(typeof result.attemptCount).toBe("number");
      });
    });

    it("乐观锁模式在更新时递增版本号", async () => {
      const updatedQuizResult = createMockQuizResult({
        attemptCount: 2,
        score: 95,
        passed: true,
        version: 2,
      });

      vi.mocked(prisma.quizResult.upsert).mockResolvedValue(updatedQuizResult);

      const result = await submitQuizResultWithOptimisticLock(
        "user-1",
        "quiz-1",
        95,
        true
      );

      expect(result.attemptCount).toBe(2);
      expect(result.version).toBe(2);
      expect(prisma.quizResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            version: { increment: 1 },
          }),
        })
      );
    });
  });

  describe("查询功能", () => {
    it("getQuizResult 按用户和测验 ID 查询", async () => {
      const quizResult = createMockQuizResult();

      vi.mocked(prisma.quizResult.findUnique).mockResolvedValue(quizResult);

      const result = await getQuizResult("user-1", "quiz-1");

      expect(result).toEqual(quizResult);
      expect(prisma.quizResult.findUnique).toHaveBeenCalledWith({
        where: { userId_quizId: { userId: "user-1", quizId: "quiz-1" } },
      });
    });

    it("getUserQuizResults 返回用户所有测验结果并按时间排序", async () => {
      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", submittedAt: new Date("2024-01-02") }),
        createMockQuizResult({ quizId: "quiz-2", submittedAt: new Date("2024-01-01") }),
      ];

      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);

      const result = await getUserQuizResults("user-1");

      expect(result).toEqual(quizResults);
      expect(prisma.quizResult.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
        orderBy: { submittedAt: "desc" },
      });
    });

    it("getOrCreateQuizResult 在记录不存在时创建新记录", async () => {
      const newQuizResult = createMockQuizResult({ attemptCount: 0 });

      vi.mocked(prisma.quizResult.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.quizResult.create).mockResolvedValue(newQuizResult);

      const result = await getOrCreateQuizResult("user-1", "quiz-1");

      expect(result).toEqual(newQuizResult);
      expect(prisma.quizResult.create).toHaveBeenCalledWith({
        data: {
          userId: "user-1",
          quizId: "quiz-1",
          attemptCount: 0,
        },
      });
    });

    it("getOrCreateQuizResult 在记录存在时返回现有记录", async () => {
      const existingQuizResult = createMockQuizResult({ attemptCount: 2 });

      vi.mocked(prisma.quizResult.findUnique).mockResolvedValue(existingQuizResult);

      const result = await getOrCreateQuizResult("user-1", "quiz-1");

      expect(result).toEqual(existingQuizResult);
      expect(prisma.quizResult.create).not.toHaveBeenCalled();
    });
  });
});

describe("certificate.server.ts - 证书生成测试", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("checkCertificateEligibility - 资格检查", () => {
    it("当所有课程和测验都通过时，返回 eligible = true", async () => {
      const check: CertificateEligibilityCheck = {
        userId: "user-1",
        courseId: "course-1",
        requiredLessons: ["lesson-1", "lesson-2"],
        requiredQuizzes: ["quiz-1", "quiz-2"],
        minimumScore: 70,
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
        createMockProgress({ lessonId: "lesson-2", completedAt: new Date() }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
        createMockQuizResult({ quizId: "quiz-2", score: 90, passed: true }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);

      const result = await checkCertificateEligibility(check);

      expect(result.success).toBe(true);
      expect(result.data?.eligible).toBe(true);
      expect(result.data?.completedLessons).toEqual(["lesson-1", "lesson-2"]);
      expect(result.data?.missingLessons).toEqual([]);
      expect(result.data?.passedQuizzes).toEqual(["quiz-1", "quiz-2"]);
      expect(result.data?.missingQuizzes).toEqual([]);
      expect(result.data?.failedQuizzes).toEqual([]);
    });

    it("当有课程未完成时，返回 eligible = false", async () => {
      const check: CertificateEligibilityCheck = {
        userId: "user-1",
        courseId: "course-1",
        requiredLessons: ["lesson-1", "lesson-2", "lesson-3"],
        requiredQuizzes: ["quiz-1"],
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
        createMockProgress({ lessonId: "lesson-2", completedAt: null }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);

      const result = await checkCertificateEligibility(check);

      expect(result.success).toBe(true);
      expect(result.data?.eligible).toBe(false);
      expect(result.data?.missingLessons).toEqual(["lesson-3"]);
    });

    it("当有测验未通过时，返回 eligible = false", async () => {
      const check: CertificateEligibilityCheck = {
        userId: "user-1",
        courseId: "course-1",
        requiredLessons: ["lesson-1"],
        requiredQuizzes: ["quiz-1", "quiz-2"],
        minimumScore: 70,
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
        createMockQuizResult({ quizId: "quiz-2", score: 60, passed: false }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);

      const result = await checkCertificateEligibility(check);

      expect(result.success).toBe(true);
      expect(result.data?.eligible).toBe(false);
      expect(result.data?.failedQuizzes).toEqual(["quiz-2"]);
    });

    it("当有测验未尝试时，返回 eligible = false", async () => {
      const check: CertificateEligibilityCheck = {
        userId: "user-1",
        courseId: "course-1",
        requiredLessons: ["lesson-1"],
        requiredQuizzes: ["quiz-1", "quiz-2"],
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);

      const result = await checkCertificateEligibility(check);

      expect(result.success).toBe(true);
      expect(result.data?.eligible).toBe(false);
      expect(result.data?.missingQuizzes).toEqual(["quiz-2"]);
    });
  });

  describe("issueCertificate - 证书颁发", () => {
    it("当用户符合资格时，成功颁发证书", async () => {
      const config: CourseCompletionConfig = {
        courseId: "course-1",
        courseName: "React 高级开发",
        lessonIds: ["lesson-1"],
        quizIds: ["quiz-1"],
        passingScore: 70,
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
      ];

      const mockCertificate = createMockCertificate({
        courseName: "React 高级开发",
        holderName: "张三",
      });

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);
      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(null);
      vi.mocked(prisma.certificate.create).mockResolvedValue(mockCertificate);

      const result = await issueCertificate("user-1", config, "张三");

      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe("user-1");
      expect(result.data?.courseId).toBe("course-1");
      expect(result.data?.courseName).toBe("React 高级开发");
      expect(result.data?.holderName).toBe("张三");
    });

    it("当用户不符合资格时，返回错误", async () => {
      const config: CourseCompletionConfig = {
        courseId: "course-1",
        lessonIds: ["lesson-1"],
        quizIds: ["quiz-1"],
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: null }),
      ];

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue([]);

      const result = await issueCertificate("user-1", config);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe("VALIDATION_ERROR");
      expect(result.error?.message).toBe("User is not eligible for certificate");
    });

    it("当证书已存在时，返回现有证书（幂等性）", async () => {
      const config: CourseCompletionConfig = {
        courseId: "course-1",
        lessonIds: ["lesson-1"],
        quizIds: ["quiz-1"],
      };

      const progressRecords = [
        createMockProgress({ lessonId: "lesson-1", completedAt: new Date() }),
      ];

      const quizResults = [
        createMockQuizResult({ quizId: "quiz-1", score: 85, passed: true }),
      ];

      const existingCertificate = createMockCertificate({
        certificateNumber: "CERT-EXISTING-001",
        issuedAt: new Date("2024-01-01"),
      });

      vi.mocked(prisma.progress.findMany).mockResolvedValue(progressRecords);
      vi.mocked(prisma.quizResult.findMany).mockResolvedValue(quizResults);
      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(existingCertificate);

      const result = await issueCertificate("user-1", config);

      expect(result.success).toBe(true);
      expect(result.data?.certificateNumber).toBe("CERT-EXISTING-001");
      expect(prisma.certificate.create).not.toHaveBeenCalled();
    });
  });

  describe("isCertificateIssued - 证书是否已颁发", () => {
    it("当证书存在时返回 true", async () => {
      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(createMockCertificate());

      const result = await isCertificateIssued("user-1", "course-1");

      expect(result).toBe(true);
    });

    it("当证书不存在时返回 false", async () => {
      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(null);

      const result = await isCertificateIssued("user-1", "course-1");

      expect(result).toBe(false);
    });
  });

  describe("getCertificate - 获取单个证书", () => {
    it("当证书存在时返回证书数据", async () => {
      const mockCertificate = createMockCertificate({
        certificateNumber: "CERT-GET-001",
      });

      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(mockCertificate);

      const result = await getCertificate("user-1", "course-1");

      expect(result).not.toBeNull();
      expect(result?.certificateNumber).toBe("CERT-GET-001");
    });

    it("当证书不存在时返回 null", async () => {
      vi.mocked(prisma.certificate.findUnique).mockResolvedValue(null);

      const result = await getCertificate("user-1", "course-1");

      expect(result).toBeNull();
    });
  });

  describe("getUserCertificates - 获取用户所有证书", () => {
    it("返回用户所有证书并按颁发时间排序", async () => {
      const certificates = [
        createMockCertificate({ courseId: "course-2", issuedAt: new Date("2024-02-01") }),
        createMockCertificate({ courseId: "course-1", issuedAt: new Date("2024-01-01") }),
      ];

      vi.mocked(prisma.certificate.findMany).mockResolvedValue(certificates);

      const result = await getUserCertificates("user-1");

      expect(result).toHaveLength(2);
      expect(prisma.certificate.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
        orderBy: { issuedAt: "desc" },
      });
    });

    it("当用户没有证书时返回空数组", async () => {
      vi.mocked(prisma.certificate.findMany).mockResolvedValue([]);

      const result = await getUserCertificates("user-1");

      expect(result).toEqual([]);
    });
  });
});
