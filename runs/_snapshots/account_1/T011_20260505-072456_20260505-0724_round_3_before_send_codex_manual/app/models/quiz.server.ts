import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function checkQuizAvailability(userId: string, quizId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!quizId) {
    throw new Error("测验ID不能为空");
  }

  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId }
    });

    if (!quiz) {
      throw new Error(`测验不存在: ${quizId}`);
    }

    const existingResults = await prisma.quizResult.findMany({
      where: {
        userId,
        quizId
      },
      orderBy: {
        attemptNumber: "desc"
      }
    });

    const attemptCount = existingResults.length;
    const maxAttempts = quiz.maxAttempts;
    const remainingAttempts = maxAttempts - attemptCount;

    const hasPassed = existingResults.some(result => result.isPassed);

    let canAttempt = false;
    let reason = "";

    if (hasPassed) {
      reason = "您已通过该测验，无需再次尝试";
      canAttempt = false;
    } else if (remainingAttempts <= 0) {
      reason = `已达到最大尝试次数 (${maxAttempts}次)`;
      canAttempt = false;
    } else {
      reason = `还可以尝试 ${remainingAttempts} 次`;
      canAttempt = true;
    }

    return {
      quizId,
      maxAttempts,
      attemptCount,
      remainingAttempts,
      hasPassed,
      canAttempt,
      reason,
      latestResult: existingResults[0] || null
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("测验不存在")) {
        throw error;
      }
      throw new Error(`检查测验可用性失败: ${error.message}`);
    }
    throw new Error("检查测验可用性时发生未知错误");
  }
}

export async function submitQuiz(
  userId: string,
  quizId: string,
  answers: Array<{ questionId: string; selectedOptionId: string }>
) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!quizId) {
    throw new Error("测验ID不能为空");
  }
  if (!answers || answers.length === 0) {
    throw new Error("答案不能为空");
  }

  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      include: {
        questions: {
          include: {
            options: true
          },
          orderBy: {
            order: "asc"
          }
        }
      }
    });

    if (!quiz) {
      throw new Error(`测验不存在: ${quizId}`);
    }

    const questionIds = quiz.questions.map(q => q.id);
    const answerQuestionIds = answers.map(a => a.questionId);

    const missingQuestions = questionIds.filter(id => !answerQuestionIds.includes(id));
    if (missingQuestions.length > 0) {
      throw new Error(`缺少问题答案: ${missingQuestions.length} 个问题未回答`);
    }

    const extraQuestions = answerQuestionIds.filter(id => !questionIds.includes(id));
    if (extraQuestions.length > 0) {
      throw new Error(`存在不属于该测验的问题ID`);
    }

    let correctCount = 0;
    const totalQuestions = quiz.questions.length;

    const userAnswersData = [];

    for (const question of quiz.questions) {
      const answer = answers.find(a => a.questionId === question.id);
      if (!answer) {
        throw new Error(`问题 ${question.id} 没有答案`);
      }

      const correctOption = question.options.find(o => o.isCorrect);
      const selectedOption = question.options.find(o => o.id === answer.selectedOptionId);

      if (!selectedOption) {
        throw new Error(`选项 ${answer.selectedOptionId} 不存在`);
      }

      const isCorrect = correctOption?.id === selectedOption.id;
      if (isCorrect) {
        correctCount++;
      }

      userAnswersData.push({
        questionId: question.id,
        selectedOptionId: selectedOption.id,
        isCorrect
      });
    }

    const score = Math.round((correctCount / totalQuestions) * 100);
    const isPassed = score >= quiz.passingScore;

    const result = await prisma.$transaction(async (tx) => {
      const hasPassed = await tx.quizResult.findFirst({
        where: {
          userId,
          quizId,
          isPassed: true
        }
      });

      if (hasPassed) {
        throw new Error("您已通过该测验，无需再次尝试");
      }

      const attemptCount = await tx.quizResult.count({
        where: {
          userId,
          quizId
        }
      });

      if (attemptCount >= quiz.maxAttempts) {
        throw new Error(`已达到最大尝试次数 (${quiz.maxAttempts}次)`);
      }

      const attemptNumber = attemptCount + 1;

      const quizResult = await tx.quizResult.create({
        data: {
          userId,
          quizId,
          attemptNumber,
          score,
          isPassed
        }
      });

      await tx.userAnswer.createMany({
        data: userAnswersData.map(ua => ({
          ...ua,
          quizResultId: quizResult.id
        }))
      });

      return quizResult;
    });

    const newAvailability = await checkQuizAvailability(userId, quizId);

    return {
      result,
      correctCount,
      totalQuestions,
      score,
      isPassed,
      passingScore: quiz.passingScore,
      attemptNumber: result.attemptNumber,
      remainingAttempts: newAvailability.remainingAttempts,
      canAttemptAgain: newAvailability.canAttempt
    };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("测验不存在") ||
        error.message.includes("缺少问题") ||
        error.message.includes("已达到最大尝试次数") ||
        error.message.includes("您已通过该测验")
      ) {
        throw error;
      }
      throw new Error(`提交测验失败: ${error.message}`);
    }
    throw new Error("提交测验时发生未知错误");
  }
}

export async function getQuizResults(userId: string, quizId: string) {
  if (!userId) {
    throw new Error("用户ID不能为空");
  }
  if (!quizId) {
    throw new Error("测验ID不能为空");
  }

  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      include: {
        questions: {
          include: {
            options: true
          },
          orderBy: {
            order: "asc"
          }
        }
      }
    });

    if (!quiz) {
      throw new Error(`测验不存在: ${quizId}`);
    }

    const results = await prisma.quizResult.findMany({
      where: {
        userId,
        quizId
      },
      include: {
        answers: {
          include: {
            question: {
              include: {
                options: true
              }
            }
          }
        }
      },
      orderBy: {
        attemptNumber: "asc"
      }
    });

    const bestResult = results.reduce((best, current) => {
      if (!best) return current;
      return current.score > best.score ? current : best;
    }, null);

    return {
      quiz,
      results,
      bestResult,
      attemptCount: results.length,
      maxAttempts: quiz.maxAttempts
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("测验不存在")) {
        throw error;
      }
      throw new Error(`获取测验结果失败: ${error.message}`);
    }
    throw new Error("获取测验结果时发生未知错误");
  }
}
