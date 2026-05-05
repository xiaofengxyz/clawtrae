import { describe, it, expect } from "vitest";
import {
  setupDatabaseTest,
  createTestUser,
  createTestCourse,
  createTestChapter,
  createTestLesson,
  createTestQuiz,
  createTestQuizQuestion,
  prisma
} from "./test-utils";
import { markLessonComplete } from "../progress.server";
import { submitQuiz } from "../quiz.server";
import {
  checkCertificateEligibility,
  generateCertificate,
  getCertificate,
  getUserCertificates,
  verifyCertificate
} from "../certificate.server";

describe("证书模块测试", () => {
  setupDatabaseTest();

  describe("generateCertificate - 证书生成测试", () => {
    async function setupCompleteCourse(user: any, withQuiz: boolean = false) {
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);
      
      await markLessonComplete(user.id, lesson.id);

      if (withQuiz) {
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

        return { course, chapter, lesson, quiz, question, options };
      }

      return { course, chapter, lesson };
    }

    it("完成课程后应该可以生成证书", async () => {
      const user = await createTestUser();
      const { course } = await setupCompleteCourse(user);

      const eligibility = await checkCertificateEligibility(user.id, course.id);
      expect(eligibility.eligible).toBe(true);

      const certResult = await generateCertificate(user.id, course.id);

      expect(certResult).toBeDefined();
      expect(certResult.certificate).toBeDefined();
      expect(certResult.certificate.userId).toBe(user.id);
      expect(certResult.certificate.courseId).toBe(course.id);
      expect(certResult.certificate.certificateNumber).toMatch(/^CERT-/);
    });

    it("生成的证书应该有唯一的证书编号", async () => {
      const user = await createTestUser();
      const { course: course1 } = await setupCompleteCourse(user);
      const { course: course2 } = await setupCompleteCourse(user);

      const cert1 = await generateCertificate(user.id, course1.id);
      const cert2 = await generateCertificate(user.id, course2.id);

      expect(cert1.certificate.certificateNumber).not.toBe(cert2.certificate.certificateNumber);
    });

    it("已经生成证书后再次生成应该抛出错误", async () => {
      const user = await createTestUser();
      const { course } = await setupCompleteCourse(user);

      await generateCertificate(user.id, course.id);

      await expect(generateCertificate(user.id, course.id)).rejects.toThrow("您已获得该课程的证书");
    });

    it("并发生成同一证书应该保持幂等性", async () => {
      const user = await createTestUser();
      const { course } = await setupCompleteCourse(user);

      const promises = Array(5)
        .fill(null)
        .map(() => generateCertificate(user.id, course.id));

      const results = await Promise.allSettled(promises);

      const fulfilledCount = results.filter(r => r.status === "fulfilled").length;
      const rejectedCount = results.filter(r => r.status === "rejected").length;

      expect(fulfilledCount).toBeGreaterThanOrEqual(1);
      expect(rejectedCount).toBeGreaterThanOrEqual(0);

      const certCount = await prisma.certificate.count({
        where: { userId: user.id, courseId: course.id }
      });

      expect(certCount).toBe(1);
    });

    it("完成包含测验的课程后可以生成证书", async () => {
      const user = await createTestUser();
      const { course } = await setupCompleteCourse(user, true);

      const eligibility = await checkCertificateEligibility(user.id, course.id);
      expect(eligibility.eligible).toBe(true);

      const certResult = await generateCertificate(user.id, course.id);
      expect(certResult).toBeDefined();
      expect(certResult.certificate).toBeDefined();
    });
  });

  describe("checkCertificateEligibility - 资格检查测试", () => {
    async function setupIncompleteCourse(user: any) {
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson1 = await createTestLesson(chapter.id, { order: 1, title: "Lesson 1" });
      const lesson2 = await createTestLesson(chapter.id, { order: 2, title: "Lesson 2" });
      
      await markLessonComplete(user.id, lesson1.id);

      return { course, chapter, lesson1, lesson2 };
    }

    it("未完成课程的用户应该没有资格", async () => {
      const user = await createTestUser();
      const { course } = await setupIncompleteCourse(user);

      const eligibility = await checkCertificateEligibility(user.id, course.id);
      expect(eligibility.eligible).toBe(false);
      expect(eligibility.reason).toContain("课程未完成");
    });

    it("已获得证书的用户应该没有资格", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);
      
      await markLessonComplete(user.id, lesson.id);

      await generateCertificate(user.id, course.id);

      const eligibility = await checkCertificateEligibility(user.id, course.id);
      expect(eligibility.eligible).toBe(false);
      expect(eligibility.reason).toBe("您已获得该课程的证书");
      expect(eligibility.existingCertificate).toBeDefined();
    });
  });

  describe("getCertificate - 获取证书测试", () => {
    it("获取存在的证书应该返回证书详情", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);
      
      await markLessonComplete(user.id, lesson.id);

      const generatedCert = await generateCertificate(user.id, course.id);
      const fetchedCert = await getCertificate(user.id, course.id);

      expect(fetchedCert).not.toBeNull();
      expect(fetchedCert!.certificate.id).toBe(generatedCert.certificate.id);
      expect(fetchedCert!.user.name).toBe(user.name);
      expect(fetchedCert!.course?.id).toBe(course.id);
    });

    it("获取不存在的证书应该返回null", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();

      const fetchedCert = await getCertificate(user.id, course.id);
      expect(fetchedCert).toBeNull();
    });
  });

  describe("getUserCertificates - 获取用户证书列表测试", () => {
    it("获取用户证书列表应该返回所有证书", async () => {
      const user = await createTestUser();
      
      const course1 = await createTestCourse({ title: "Course 1" });
      const chapter1 = await createTestChapter(course1.id);
      const lesson1 = await createTestLesson(chapter1.id);
      await markLessonComplete(user.id, lesson1.id);

      const course2 = await createTestCourse({ title: "Course 2" });
      const chapter2 = await createTestChapter(course2.id);
      const lesson2 = await createTestLesson(chapter2.id);
      await markLessonComplete(user.id, lesson2.id);

      await generateCertificate(user.id, course1.id);
      await generateCertificate(user.id, course2.id);

      const result = await getUserCertificates(user.id);

      expect(result.user.id).toBe(user.id);
      expect(result.total).toBe(2);
      expect(result.certificates.length).toBe(2);
    });

    it("没有证书的用户应该返回空列表", async () => {
      const user = await createTestUser();

      const result = await getUserCertificates(user.id);

      expect(result.total).toBe(0);
      expect(result.certificates.length).toBe(0);
    });
  });

  describe("verifyCertificate - 验证证书测试", () => {
    it("有效的证书编号应该验证成功", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);
      
      await markLessonComplete(user.id, lesson.id);

      const generatedCert = await generateCertificate(user.id, course.id);
      const verification = await verifyCertificate(generatedCert.certificate.certificateNumber);

      expect(verification.valid).toBe(true);
      expect(verification.certificate).toBeDefined();
      expect(verification.certificate?.certificateNumber).toBe(generatedCert.certificate.certificateNumber);
      expect(verification.certificate?.user.name).toBe(user.name);
    });

    it("无效的证书编号应该验证失败", async () => {
      const verification = await verifyCertificate("INVALID-CERT-NUMBER");

      expect(verification.valid).toBe(false);
      expect(verification.reason).toBe("证书编号不存在");
    });
  });

  describe("边界条件测试", () => {
    it("checkCertificateEligibility - 空用户ID应该抛出错误", async () => {
      await expect(checkCertificateEligibility("", "course-123")).rejects.toThrow("用户ID不能为空");
    });

    it("checkCertificateEligibility - 空课程ID应该抛出错误", async () => {
      await expect(checkCertificateEligibility("user-123", "")).rejects.toThrow("课程ID不能为空");
    });

    it("generateCertificate - 空用户ID应该抛出错误", async () => {
      await expect(generateCertificate("", "course-123")).rejects.toThrow("用户ID不能为空");
    });

    it("generateCertificate - 空课程ID应该抛出错误", async () => {
      await expect(generateCertificate("user-123", "")).rejects.toThrow("课程ID不能为空");
    });

    it("getCertificate - 空用户ID应该抛出错误", async () => {
      await expect(getCertificate("", "course-123")).rejects.toThrow("用户ID不能为空");
    });

    it("getCertificate - 空课程ID应该抛出错误", async () => {
      await expect(getCertificate("user-123", "")).rejects.toThrow("课程ID不能为空");
    });

    it("getUserCertificates - 空用户ID应该抛出错误", async () => {
      await expect(getUserCertificates("")).rejects.toThrow("用户ID不能为空");
    });

    it("verifyCertificate - 空证书编号应该抛出错误", async () => {
      await expect(verifyCertificate("")).rejects.toThrow("证书编号不能为空");
    });

    it("不存在的用户应该抛出错误", async () => {
      await expect(getUserCertificates("non-existent-user")).rejects.toThrow("用户不存在");
    });

    it("不存在的课程应该抛出错误", async () => {
      const user = await createTestUser();
      await expect(checkCertificateEligibility(user.id, "non-existent-course")).rejects.toThrow("课程不存在");
    });
  });
});
