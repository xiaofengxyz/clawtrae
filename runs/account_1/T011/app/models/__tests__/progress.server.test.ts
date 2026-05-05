import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  setupDatabaseTest,
  createTestUser,
  createTestCourse,
  createTestChapter,
  createTestLesson,
  prisma
} from "./test-utils";
import {
  loadProgress,
  markLessonComplete,
  checkChapterProgress,
  checkCourseProgress
} from "../progress.server";

describe("进度模块测试", () => {
  setupDatabaseTest();

  describe("markLessonComplete - 幂等性测试", () => {
    it("多次标记同一课时完成应该是幂等的，不应该创建多个记录", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);

      const firstResult = await markLessonComplete(user.id, lesson.id);
      expect(firstResult).toBeDefined();
      expect(firstResult.userId).toBe(user.id);
      expect(firstResult.lessonId).toBe(lesson.id);
      expect(firstResult.completedAt).not.toBeNull();

      const firstProgressCount = await prisma.lessonProgress.count({
        where: { userId: user.id, lessonId: lesson.id }
      });
      expect(firstProgressCount).toBe(1);

      const firstCompletedAt = firstResult.completedAt;
      await new Promise(resolve => setTimeout(resolve, 10));

      const secondResult = await markLessonComplete(user.id, lesson.id);
      expect(secondResult).toBeDefined();
      expect(secondResult.userId).toBe(user.id);
      expect(secondResult.lessonId).toBe(lesson.id);
      expect(secondResult.completedAt).not.toBeNull();

      const secondProgressCount = await prisma.lessonProgress.count({
        where: { userId: user.id, lessonId: lesson.id }
      });
      expect(secondProgressCount).toBe(1);

      if (firstCompletedAt && secondResult.completedAt) {
        expect(secondResult.completedAt.getTime()).toBeGreaterThanOrEqual(firstCompletedAt.getTime());
      }
    });

    it("并发标记同一课时完成应该保持幂等性", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);

      const promises = Array(10)
        .fill(null)
        .map(() => markLessonComplete(user.id, lesson.id));

      const results = await Promise.allSettled(promises);

      const fulfilledCount = results.filter(r => r.status === "fulfilled").length;
      const rejectedCount = results.filter(r => r.status === "rejected").length;

      expect(rejectedCount).toBe(0);

      const progressCount = await prisma.lessonProgress.count({
        where: { userId: user.id, lessonId: lesson.id }
      });
      expect(progressCount).toBe(1);
    });

    it("标记不同课时完成应该各自创建记录", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson1 = await createTestLesson(chapter.id, { order: 1, title: "Lesson 1" });
      const lesson2 = await createTestLesson(chapter.id, { order: 2, title: "Lesson 2" });

      await markLessonComplete(user.id, lesson1.id);
      await markLessonComplete(user.id, lesson2.id);

      const progress1 = await prisma.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: user.id, lessonId: lesson1.id } }
      });
      const progress2 = await prisma.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: user.id, lessonId: lesson2.id } }
      });

      expect(progress1).not.toBeNull();
      expect(progress2).not.toBeNull();
      expect(progress1!.completedAt).not.toBeNull();
      expect(progress2!.completedAt).not.toBeNull();
    });
  });

  describe("边界条件测试", () => {
    it("空用户ID应该抛出错误", async () => {
      await expect(markLessonComplete("", "lesson-123")).rejects.toThrow("用户ID不能为空");
    });

    it("空课时ID应该抛出错误", async () => {
      await expect(markLessonComplete("user-123", "")).rejects.toThrow("课时ID不能为空");
    });

    it("不存在的课时应该抛出错误", async () => {
      const user = await createTestUser();
      await expect(markLessonComplete(user.id, "non-existent-lesson")).rejects.toThrow("课时不存在");
    });

    it("loadProgress - 空用户ID应该抛出错误", async () => {
      await expect(loadProgress("")).rejects.toThrow("用户ID不能为空");
    });

    it("checkChapterProgress - 空用户ID应该抛出错误", async () => {
      await expect(checkChapterProgress("", "chapter-123")).rejects.toThrow("用户ID不能为空");
    });

    it("checkChapterProgress - 空章节ID应该抛出错误", async () => {
      await expect(checkChapterProgress("user-123", "")).rejects.toThrow("章节ID不能为空");
    });

    it("checkCourseProgress - 空用户ID应该抛出错误", async () => {
      await expect(checkCourseProgress("", "course-123")).rejects.toThrow("用户ID不能为空");
    });

    it("checkCourseProgress - 空课程ID应该抛出错误", async () => {
      await expect(checkCourseProgress("user-123", "")).rejects.toThrow("课程ID不能为空");
    });
  });

  describe("进度计算测试", () => {
    it("checkChapterProgress - 没有课时的章节应该返回0%进度", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);

      const progress = await checkChapterProgress(user.id, chapter.id);

      expect(progress.totalLessons).toBe(0);
      expect(progress.completedLessons).toBe(0);
      expect(progress.progress).toBe(0);
    });

    it("checkChapterProgress - 完成所有课时应该返回100%进度", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);

      await markLessonComplete(user.id, lesson.id);

      const progress = await checkChapterProgress(user.id, chapter.id);

      expect(progress.totalLessons).toBe(1);
      expect(progress.completedLessons).toBe(1);
      expect(progress.progress).toBe(100);
      expect(progress.isComplete).toBe(true);
    });

    it("checkCourseProgress - 完成所有内容应该返回100%进度", async () => {
      const user = await createTestUser();
      const course = await createTestCourse();
      const chapter = await createTestChapter(course.id);
      const lesson = await createTestLesson(chapter.id);

      await markLessonComplete(user.id, lesson.id);

      const progress = await checkCourseProgress(user.id, course.id);

      expect(progress.totalLessons).toBe(1);
      expect(progress.completedLessons).toBe(1);
      expect(progress.lessonProgress).toBe(100);
      expect(progress.overallProgress).toBe(100);
      expect(progress.isComplete).toBe(true);
    });
  });
});
