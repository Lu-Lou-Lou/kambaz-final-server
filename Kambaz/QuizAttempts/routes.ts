import type { Express, Request, Response } from "express";
import { v4 as uuid } from "uuid";
import {
  requireCourseAccess,
  requireCourseOwner,
  requireUser,
  type CourseAuthorization,
} from "../http";
import { gradeAnswers } from "../Quizzes/grading";
import type {
  AttemptAnswer,
  Quiz,
  QuizAttempt,
  QuizEligibility,
  QuizQuestion,
} from "../Quizzes/types";
import type { QuizDao } from "../Quizzes/dao";
import { mayShowCorrectAnswers, publicQuiz } from "../Quizzes/settings";
import { studentQuestion, type QuestionsRepository } from "../Questions/dao";
import type QuizAttemptsDao from "./dao";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const terminalAttempt = (attempt: QuizAttempt) =>
  attempt.status === "SUBMITTED" || attempt.status === "EXPIRED";

const possiblePoints = (questions: QuizQuestion[]) =>
  questions.reduce((sum, question) => sum + question.points, 0);

const parseDate = (value: string | null) =>
  value === null ? null : new Date(value).getTime();

const availabilityReason = (quiz: Quiz, now: number) => {
  if (!quiz.published) return "This quiz is not published.";
  const availableFrom = parseDate(quiz.availableFrom);
  if (availableFrom !== null && now < availableFrom) {
    return "This quiz is not open yet.";
  }
  const availableUntil = parseDate(quiz.availableUntil);
  if (availableUntil !== null && now >= availableUntil) {
    return "This quiz is closed.";
  }
  return null;
};

const eligibility = (
  quiz: Quiz,
  attempts: QuizAttempt[],
  now: number,
): QuizEligibility => {
  const attemptsUsed = attempts.filter(terminalAttempt).length;
  const allowedAttempts = quiz.multipleAttempts ? quiz.maxAttempts : 1;
  const attemptsRemaining = Math.max(allowedAttempts - attemptsUsed, 0);
  const reason = availabilityReason(quiz, now) ??
    (attemptsRemaining === 0 ? "No attempts remaining." : null);
  return {
    canStart: reason === null,
    reason,
    attemptsUsed,
    attemptsRemaining,
  };
};

const attemptTimeExpired = (quiz: Quiz, attempt: QuizAttempt, now: number) => {
  if (quiz.timeLimitMinutes === null) return false;
  const startedAt = new Date(attempt.startedAt).getTime();
  return now >= startedAt + quiz.timeLimitMinutes * 60_000;
};

const attemptExpired = (quiz: Quiz, attempt: QuizAttempt, now: number) => {
  if (attemptTimeExpired(quiz, attempt, now)) return true;
  const availableUntil = parseDate(quiz.availableUntil);
  return availableUntil !== null && now >= availableUntil;
};

const answerFields = {
  MULTIPLE_CHOICE: new Set(["questionId", "selectedChoiceId"]),
  TRUE_FALSE: new Set(["questionId", "booleanAnswer"]),
  FILL_IN_BLANK: new Set(["questionId", "textAnswer"]),
} satisfies Record<QuizQuestion["type"], Set<string>>;

const parseAnswers = (
  value: unknown,
  questions: QuizQuestion[],
): AttemptAnswer[] | null => {
  if (!Array.isArray(value)) return null;
  const answers: AttemptAnswer[] = [];
  const seen = new Set<string>();

  for (const candidate of value) {
    if (!isRecord(candidate) || typeof candidate.questionId !== "string") {
      return null;
    }
    const question = questions.find(
      (item) => item._id === candidate.questionId,
    );
    if (!question || seen.has(question._id)) return null;
    if (!Object.keys(candidate).every((key) => answerFields[question.type].has(key))) {
      return null;
    }

    if (question.type === "MULTIPLE_CHOICE") {
      if (
        typeof candidate.selectedChoiceId !== "string" ||
        !question.choices.some(
          (choice) => choice._id === candidate.selectedChoiceId,
        )
      ) {
        return null;
      }
      answers.push({
        questionId: question._id,
        selectedChoiceId: candidate.selectedChoiceId,
      });
    } else if (question.type === "TRUE_FALSE") {
      if (typeof candidate.booleanAnswer !== "boolean") return null;
      answers.push({
        questionId: question._id,
        booleanAnswer: candidate.booleanAnswer,
      });
    } else {
      if (typeof candidate.textAnswer !== "string") return null;
      answers.push({
        questionId: question._id,
        textAnswer: candidate.textAnswer,
      });
    }
    seen.add(question._id);
  }

  return answers;
};

const readAnswers = (body: unknown, questions: QuizQuestion[]) =>
  isRecord(body) ? parseAnswers(body.answers, questions) : null;

const sameAnswer = (left: AttemptAnswer, right: AttemptAnswer) => {
  if (left.questionId !== right.questionId) return false;
  if ("selectedChoiceId" in left) {
    return "selectedChoiceId" in right &&
      left.selectedChoiceId === right.selectedChoiceId;
  }
  if ("booleanAnswer" in left) {
    return "booleanAnswer" in right &&
      left.booleanAnswer === right.booleanAnswer;
  }
  return "textAnswer" in right && left.textAnswer === right.textAnswer;
};

const preservesLockedAnswers = (
  savedAnswers: AttemptAnswer[],
  nextAnswers: AttemptAnswer[],
) => savedAnswers.every((saved) => {
  const next = nextAnswers.find((answer) => answer.questionId === saved.questionId);
  return next !== undefined && sameAnswer(saved, next);
});

const student = (req: Request, res: Response) => {
  const user = requireUser(req, res);
  if (!user) return;
  if (user.role === "STUDENT") return user;
  res.status(403).json({ message: "Student access is required." });
};

const shuffledQuestions = (questions: QuizQuestion[], shuffle: boolean) => {
  if (!shuffle) return questions;
  return questions.map((question) => {
    if (question.type !== "MULTIPLE_CHOICE") return question;
    const choices = [...question.choices];
    for (let index = choices.length - 1; index > 0; index -= 1) {
      const target = Math.floor(Math.random() * (index + 1));
      [choices[index], choices[target]] = [choices[target], choices[index]];
    }
    return { ...question, choices };
  });
};

function studentResult(attempt: QuizAttempt, quiz: Quiz): QuizAttempt {
  if (mayShowCorrectAnswers(quiz)) return attempt;
  return {
    ...attempt,
    questionResults: attempt.questionResults.map(({ correctAnswer, ...result }) => result),
  };
}

export default function QuizAttemptRoutes(
  app: Express, access: CourseAuthorization, quizzes: QuizDao, dao: ReturnType<typeof QuizAttemptsDao>, questionsDao: QuestionsRepository,
) {

  const findQuizInCourse = async (
    courseId: string,
    quizId: string,
    res: Response,
  ) => {
    const quiz = await quizzes.findQuiz(quizId);
    if (!quiz || quiz.courseId !== courseId) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    return quiz;
  };

  const ownedAttempt = async (
    req: Request<{ attemptId: string }>,
    res: Response,
  ) => {
    const user = student(req, res);
    if (!user) return;
    const attempt = dao.findAttempt(req.params.attemptId);
    if (!attempt || attempt.studentId !== user._id) {
      res.status(404).json({ message: "Attempt not found." });
      return;
    }
    const quiz = await quizzes.findQuiz(attempt.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (!await requireCourseAccess(req, res, access, quiz.courseId)) return;
    return { attempt, quiz };
  };

  const completeAttempt = async (
    attempt: QuizAttempt, answers: AttemptAnswer[], now: number, expired: boolean,
  ) => {
    const { questions, answerKey } = dao.getAttemptQuestions(attempt);
    const results = gradeAnswers({ questions, answers, answerKey, showCorrectAnswers: true });
    return dao.completeAttempt(attempt, {
      status: expired ? "EXPIRED" : "SUBMITTED",
      submittedAt: new Date(now).toISOString(),
      answers,
      score: results.reduce((sum, result) => sum + result.awardedPoints, 0),
      questionResults: results,
    });
  };

  const expireActiveAttempt = async (quiz: Quiz, userId: string) => {
    const active = dao.findStudentAttempts(quiz._id, userId)
      .find((attempt) => attempt.status === "IN_PROGRESS");
    const now = Date.now();
    if (active && attemptExpired(quiz, active, now)) {
      await completeAttempt(active, active.answers, now, true);
      return null;
    }
    return active ?? null;
  };

  const withOwnedAttempt = async (
    req: Request<{ attemptId: string }>,
    res: Response,
    update: (context: { attempt: QuizAttempt; quiz: Quiz }) => Promise<void>,
  ) => {
    const candidate = dao.findAttempt(req.params.attemptId);
    if (!candidate) {
      if (student(req, res)) res.status(404).json({ message: "Attempt not found." });
      return;
    }
    await quizzes.withQuizWrite(candidate.quizId, async () => {
      const context = await ownedAttempt(req, res);
      if (context) await update(context);
    });
  };

  const review = async (attempt: QuizAttempt, quiz: Quiz) => ({
    ...studentResult(attempt, quiz),
    questions: (await dao.getReviewQuestions(attempt)).map(studentQuestion),
  });

  app.get("/api/courses/:courseId/quizzes/:quizId/take", async (req, res) => {
    const user = requireUser(req, res);
    if (!user) return;
    if (!await requireCourseAccess(req, res, access, req.params.courseId)) return;
    const quiz = await findQuizInCourse(req.params.courseId, req.params.quizId, res);
    if (!quiz) return;

    if (user.role !== "STUDENT") {
      res.json({
        quiz: publicQuiz(quiz),
        questions: shuffledQuestions(
          await questionsDao.findStudentQuestions(quiz._id),
          quiz.shuffleAnswers,
        ),
        eligibility: {
          canStart: true,
          reason: null,
          attemptsUsed: 0,
          attemptsRemaining: 0,
        } satisfies QuizEligibility,
        activeAttempt: null,
      });
      return;
    }

    if (!quiz.published) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    await quizzes.withQuizWrite(quiz._id, async () => {
      const current = await findQuizInCourse(req.params.courseId, quiz._id, res);
      if (!current) return;
      if (!current.published) {
        res.status(404).json({ message: "Quiz not found." });
        return;
      }
      const activeAttempt = await expireActiveAttempt(current, user._id);
      const attempts = dao.findStudentAttempts(current._id, user._id);
      const questions = activeAttempt
        ? dao.getAttemptQuestions(activeAttempt).questions.map(studentQuestion)
        : await questionsDao.findStudentQuestions(current._id);
      res.set("Cache-Control", "no-store").json({
        quiz: publicQuiz(current),
        questions: shuffledQuestions(questions, current.shuffleAnswers),
        eligibility: eligibility(current, attempts, Date.now()),
        activeAttempt,
      });
    });
  });

  app.post("/api/courses/:courseId/quizzes/:quizId/attempts", async (req, res) => {
    await quizzes.withQuizWrite(req.params.quizId, async () => {
      const user = student(req, res);
      if (!user) return;
      if (!await requireCourseAccess(req, res, access, req.params.courseId)) return;
      const quiz = await findQuizInCourse(req.params.courseId, req.params.quizId, res);
      if (!quiz) return;
      if (!isRecord(req.body)) {
        res.status(400).json({ message: "Provide an attempt request object." });
        return;
      }
      if (
        quiz.accessCodeRequired &&
        req.body.accessCode !== quiz.accessCode
      ) {
        res.status(403).json({ message: "The quiz access code is incorrect." });
        return;
      }

      if (!quiz.published) {
        res.status(404).json({ message: "Quiz not found." });
        return;
      }
      const active = await expireActiveAttempt(quiz, user._id);
      if (active) {
        res.json(active);
        return;
      }
      const attempts = dao.findStudentAttempts(quiz._id, user._id);
      const currentEligibility = eligibility(quiz, attempts, Date.now());
      if (!currentEligibility.canStart) {
        res.status(403).json({ message: currentEligibility.reason });
        return;
      }
      const { questions, answerKey } = await questionsDao.getQuestionSnapshot(quiz._id);
      res.json(
        await dao.createAttempt({
          quizId: quiz._id,
          studentId: user._id,
          attemptNumber: currentEligibility.attemptsUsed + 1,
          possiblePoints: possiblePoints(questions),
          startedAt: new Date().toISOString(),
        }, { questions, answerKey }),
      );
    });
  });

  app.put("/api/quiz-attempts/:attemptId/answers", (req, res) =>
    withOwnedAttempt(req, res, async ({ attempt, quiz }) => {
      if (attempt.status !== "IN_PROGRESS" || attemptExpired(quiz, attempt, Date.now())) {
        res.status(409).json({ message: "The attempt is closed. No more answers can be saved." });
        return;
      }
      const answers = readAnswers(req.body, dao.getAttemptQuestions(attempt).questions);
      if (!answers) {
        res.status(400).json({ message: "Provide valid quiz answers." });
        return;
      }
      if (quiz.lockQuestionsAfterAnswering && !preservesLockedAnswers(attempt.answers, answers)) {
        res.status(409).json({ message: "Locked answers cannot be changed." });
        return;
      }
      const saved = await dao.saveAnswers(attempt, answers);
      if (!saved) {
        res.status(409).json({ message: "This attempt changed. Reload it before saving again." });
        return;
      }
      res.json(saved);
    }));

  app.post("/api/quiz-attempts/:attemptId/submit", (req, res) =>
    withOwnedAttempt(req, res, async ({ attempt, quiz }) => {
      if (attempt.status !== "IN_PROGRESS") {
        res.status(409).json({ message: "This attempt has already been submitted." });
        return;
      }
      const now = Date.now();
      const expired = attemptExpired(quiz, attempt, now);
      const answers = expired ? attempt.answers : readAnswers(req.body, dao.getAttemptQuestions(attempt).questions);
      if (!answers) {
        res.status(400).json({ message: "Provide valid quiz answers." });
        return;
      }
      if (quiz.lockQuestionsAfterAnswering && !preservesLockedAnswers(attempt.answers, answers)) {
        res.status(409).json({ message: "Locked answers cannot be changed." });
        return;
      }
      const completed = await completeAttempt(attempt, answers, now, expired);
      if (!completed) {
        res.status(409).json({ message: "This attempt has already been submitted." });
        return;
      }
      res.set("Cache-Control", "no-store").json(await review(completed, quiz));
    }));

  app.get("/api/quizzes/:quizId/attempts/latest", async (req, res) => {
    const user = student(req, res);
    if (!user) return;
    const quiz = await quizzes.findQuiz(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (!await requireCourseAccess(req, res, access, quiz.courseId)) return;
    const latest = dao.findLatestStudentAttempt(quiz._id, user._id);
    res.set("Cache-Control", "no-store").json(latest ? await review(latest, quiz) : null);
  });

  app.post("/api/quizzes/:quizId/preview", async (req, res) => {
    if (!requireUser(req, res)) return;
    const quiz = await quizzes.findQuiz(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (!await requireCourseOwner(req, res, access, quiz.courseId)) return;
    const { questions, answerKey } = await questionsDao.getQuestionSnapshot(quiz._id);
    const answers = readAnswers(req.body, questions);
    if (!answers) {
      res.status(400).json({ message: "Provide valid quiz answers." });
      return;
    }
    const now = new Date().toISOString();
    const results = gradeAnswers({
      questions,
      answers,
      answerKey,
      showCorrectAnswers: mayShowCorrectAnswers(quiz),
    });
    const preview: QuizAttempt = {
      _id: `preview-${uuid()}`,
      quizId: quiz._id,
      studentId: "FACULTY_PREVIEW",
      attemptNumber: 0,
      status: "SUBMITTED",
      startedAt: now,
      submittedAt: now,
      answers,
      score: results.reduce((sum, result) => sum + result.awardedPoints, 0),
      possiblePoints: possiblePoints(questions),
      questionResults: results,
    };
    res.json({ ...preview, questions: questions.map(studentQuestion) });
  });
}
