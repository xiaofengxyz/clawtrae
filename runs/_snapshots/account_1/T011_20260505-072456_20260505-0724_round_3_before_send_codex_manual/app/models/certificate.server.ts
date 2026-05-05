import { PrismaClient } from "@prisma/client";
import { checkCourseProgress } from "./progress.server";

const prisma = new PrismaClient();

function generateCertificateNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `CERT-${timestamp}-${random}`;
}

export async function checkCertificateEligibility(userId: string, courseId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!courseId) {
    throw new Error("课程ID不能为空");
  }

  try {
    const existingCertificate = await prisma.certificate.findUnique({
      where: {
        userId_courseId: {
          userId,
          courseId
        }
      }
    });

    if (existingCertificate) {
      return {
        eligible: false,
        reason: "您已获得该课程的证书",
        existingCertificate
      };
    }

    const progress = await checkCourseProgress(userId, courseId);

    if (!progress.isComplete) {
      const uncompletedItems = [];
      if (progress.lessonProgress < 100) {
        uncompletedItems.push(`课时进度: ${progress.lessonProgress.toFixed(1)}% (${progress.completedLessons}/${progress.totalLessons})`);
      }
      if (progress.totalQuizzes > 0 && progress.quizProgress < 100) {
        uncompletedItems.push(`测验进度: ${progress.quizProgress.toFixed(1)}% (${progress.passedQuizCount}/${progress.totalQuizzes})`);
      }
      return {
        eligible: false,
        reason: `课程未完成: ${uncompletedItems.join("; ")}`,
        progress
      };
    }

    return {
      eligible: true,
      reason: "符合证书获取条件",
      progress
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("课程不存在")) {
        throw error;
      }
      throw new Error(`检查证书资格失败: ${error.message}`);
    }
    throw new Error("检查证书资格时发生未知错误");
  }
}

export async function generateCertificate(userId: string, courseId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!courseId) {
    throw new Error("课程ID不能为空");
  }

  try {
    const eligibility = await checkCertificateEligibility(userId, courseId);

    if (!eligibility.eligible) {
      throw new Error(eligibility.reason);
    }

    const user = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      throw new Error(`用户不存在: ${userId}`);
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId }
    });

    if (!course) {
      throw new Error(`课程不存在: ${courseId}`);
    }

    const certificate = await prisma.certificate.create({
      data: {
        userId,
        courseId,
        certificateNumber: generateCertificateNumber(),
        issuedAt: new Date()
      }
    });

    return {
      certificate,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      },
      course: {
        id: course.id,
        title: course.title,
        description: course.description
      }
    };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("用户不存在") ||
        error.message.includes("课程不存在") ||
        error.message.includes("您已获得该课程的证书") ||
        error.message.includes("课程未完成")
      ) {
        throw error;
      }
      throw new Error(`生成证书失败: ${error.message}`);
    }
    throw new Error("生成证书时发生未知错误");
  }
}

export async function getCertificate(userId: string, courseId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!courseId) {
    throw new Error("课程ID不能为空");
  }

  try {
    const certificate = await prisma.certificate.findUnique({
      where: {
        userId_courseId: {
          userId,
          courseId
        }
      },
      include: {
        user: true
      }
    });

    if (!certificate) {
      return null;
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId }
    });

    return {
      certificate,
      user: {
        id: certificate.user.id,
        name: certificate.user.name,
        email: certificate.user.email
      },
      course
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`获取证书失败: ${error.message}`);
    }
    throw new Error("获取证书时发生未知错误");
  }
}

export async function getUserCertificates(userId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        certificates: {
          orderBy: {
            issuedAt: "desc"
          }
        }
      }
    });

    if (!user) {
      throw new Error(`用户不存在: ${userId}`);
    }

    const certificatesWithCourse = await Promise.all(
      user.certificates.map(async (cert) => {
        const course = await prisma.course.findUnique({
          where: { id: cert.courseId }
        });
        return {
          certificate: cert,
          course
        };
      })
    );

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      },
      certificates: certificatesWithCourse,
      total: certificatesWithCourse.length
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("用户不存在")) {
        throw error;
      }
      throw new Error(`获取用户证书列表失败: ${error.message}`);
    }
    throw new Error("获取用户证书列表时发生未知错误");
  }
}

export async function verifyCertificate(certificateNumber: string) {
  if (!certificateNumber) {
    throw new Error("证书编号不能为空");
  }

  try {
    const certificate = await prisma.certificate.findUnique({
      where: {
        certificateNumber
      },
      include: {
        user: true
      }
    });

    if (!certificate) {
      return {
        valid: false,
        reason: "证书编号不存在"
      };
    }

    const course = await prisma.course.findUnique({
      where: { id: certificate.courseId }
    });

    return {
      valid: true,
      certificate: {
        certificateNumber: certificate.certificateNumber,
        issuedAt: certificate.issuedAt,
        user: {
          name: certificate.user.name
        },
        course: {
          title: course?.title,
          description: course?.description
        }
      }
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`验证证书失败: ${error.message}`);
    }
    throw new Error("验证证书时发生未知错误");
  }
}
