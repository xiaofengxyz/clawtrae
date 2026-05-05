import { prisma } from "~/utils/db.server";
import {
  executeIdempotentOperation,
  OperationResult,
  createSuccessResult,
  createErrorResult,
  ErrorCodes,
} from "~/utils/shared.server";

export type CertificateEligibilityCheck = {
  userId: string;
  courseId: string;
  requiredLessons: string[];
  requiredQuizzes: string[];
  minimumScore?: number;
};

export type CertificateEligibilityResult = {
  eligible: boolean;
  completedLessons: string[];
  missingLessons: string[];
  passedQuizzes: string[];
  failedQuizzes: string[];
  missingQuizzes: string[];
};

export type CertificateData = {
  id: string;
  userId: string;
  courseId: string;
  issuedAt: Date;
  certificateNumber: string;
  holderName?: string;
  courseName?: string;
};

export type CourseCompletionConfig = {
  courseId: string;
  courseName?: string;
  lessonIds: string[];
  quizIds: string[];
  passingScore?: number;
};

function generateCertificateNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `CERT-${timestamp}-${random}`;
}

export async function checkCertificateEligibility(
  check: CertificateEligibilityCheck
): Promise<OperationResult<CertificateEligibilityResult>> {
  try {
    const { userId, requiredLessons, requiredQuizzes, minimumScore = 70 } = check;

    const [progressRecords, quizResults] = await Promise.all([
      prisma.progress.findMany({
        where: {
          userId,
          lessonId: { in: requiredLessons },
        },
      }),
      prisma.quizResult.findMany({
        where: {
          userId,
          quizId: { in: requiredQuizzes },
        },
      }),
    ]);

    const completedLessons = progressRecords
      .filter((p) => p.completedAt !== null)
      .map((p) => p.lessonId);

    const missingLessons = requiredLessons.filter(
      (id) => !completedLessons.includes(id)
    );

    const passedQuizzes = quizResults
      .filter((q) => q.passed === true && (q.score ?? 0) >= minimumScore)
      .map((q) => q.quizId);

    const failedQuizzes = quizResults
      .filter((q) => q.passed === false || (q.score ?? 0) < minimumScore)
      .map((q) => q.quizId);

    const attemptedQuizIds = quizResults.map((q) => q.quizId);
    const missingQuizzes = requiredQuizzes.filter(
      (id) => !attemptedQuizIds.includes(id)
    );

    const eligible =
      missingLessons.length === 0 &&
      missingQuizzes.length === 0 &&
      failedQuizzes.length === 0;

    return createSuccessResult({
      eligible,
      completedLessons,
      missingLessons,
      passedQuizzes,
      failedQuizzes,
      missingQuizzes,
    });
  } catch (error) {
    return createErrorResult(
      ErrorCodes.DATABASE_ERROR,
      "Failed to check certificate eligibility",
      error
    );
  }
}

export async function isCertificateIssued(
  userId: string,
  courseId: string
): Promise<boolean> {
  const existing = await prisma.certificate.findUnique({
    where: {
      userId_courseId: { userId, courseId },
    },
  });
  return existing !== null;
}

export async function issueCertificate(
  userId: string,
  config: CourseCompletionConfig,
  holderName?: string
): Promise<OperationResult<CertificateData>> {
  try {
    const eligibilityCheck: CertificateEligibilityCheck = {
      userId,
      courseId: config.courseId,
      requiredLessons: config.lessonIds,
      requiredQuizzes: config.quizIds,
      minimumScore: config.passingScore,
    };

    const eligibilityResult = await checkCertificateEligibility(eligibilityCheck);

    if (!eligibilityResult.success) {
      return eligibilityResult as OperationResult<CertificateData>;
    }

    if (!eligibilityResult.data?.eligible) {
      return createErrorResult(
        ErrorCodes.VALIDATION_ERROR,
        "User is not eligible for certificate",
        eligibilityResult.data
      );
    }

    const existingCertificate = await prisma.certificate.findUnique({
      where: {
        userId_courseId: { userId, courseId: config.courseId },
      },
    });

    if (existingCertificate) {
      return createSuccessResult({
        id: existingCertificate.id,
        userId: existingCertificate.userId,
        courseId: existingCertificate.courseId,
        issuedAt: existingCertificate.issuedAt,
        certificateNumber: existingCertificate.certificateNumber,
        holderName: existingCertificate.holderName ?? undefined,
        courseName: existingCertificate.courseName ?? undefined,
      });
    }

    const certificate = await prisma.certificate.create({
      data: {
        userId,
        courseId: config.courseId,
        courseName: config.courseName,
        holderName,
        certificateNumber: generateCertificateNumber(),
        issuedAt: new Date(),
      },
    });

    return createSuccessResult({
      id: certificate.id,
      userId: certificate.userId,
      courseId: certificate.courseId,
      issuedAt: certificate.issuedAt,
      certificateNumber: certificate.certificateNumber,
      holderName: certificate.holderName ?? undefined,
      courseName: certificate.courseName ?? undefined,
    });
  } catch (error) {
    return createErrorResult(
      ErrorCodes.DATABASE_ERROR,
      "Failed to issue certificate",
      error
    );
  }
}

export async function getCertificate(
  userId: string,
  courseId: string
): Promise<CertificateData | null> {
  const certificate = await prisma.certificate.findUnique({
    where: {
      userId_courseId: { userId, courseId },
    },
  });

  if (!certificate) {
    return null;
  }

  return {
    id: certificate.id,
    userId: certificate.userId,
    courseId: certificate.courseId,
    issuedAt: certificate.issuedAt,
    certificateNumber: certificate.certificateNumber,
    holderName: certificate.holderName ?? undefined,
    courseName: certificate.courseName ?? undefined,
  };
}

export async function getUserCertificates(userId: string): Promise<CertificateData[]> {
  const certificates = await prisma.certificate.findMany({
    where: { userId },
    orderBy: { issuedAt: "desc" },
  });

  return certificates.map((cert) => ({
    id: cert.id,
    userId: cert.userId,
    courseId: cert.courseId,
    issuedAt: cert.issuedAt,
    certificateNumber: cert.certificateNumber,
    holderName: cert.holderName ?? undefined,
    courseName: cert.courseName ?? undefined,
  }));
}

export async function issueCertificateIdempotent(
  userId: string,
  config: CourseCompletionConfig,
  holderName?: string
): Promise<OperationResult<CertificateData>> {
  return executeIdempotentOperation(
    () => getCertificate(userId, config.courseId),
    (existing) => existing !== null,
    async () => {
      const result = await issueCertificate(userId, config, holderName);
      return result;
    }
  ) as Promise<OperationResult<CertificateData>>;
}
