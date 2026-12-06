import type { Express, Request, Response } from "express";
import { requireCourseAccess, requireCourseOwner, type CourseAuthorization } from "../http";
import type { QuestionsRepository } from "../Questions/dao";
import type QuizAttemptsDao from "../QuizAttempts/dao";
import type { QuizDao } from "./dao";
import { defaultQuizSettings, publicQuiz, readQuizChanges } from "./settings";
import type { Quiz } from "./types";

const collectionPath = "/api/courses/:courseId/quizzes";
const quizPath = `${collectionPath}/:quizId`;

export default function QuizRoutes(
  app: Express, access: CourseAuthorization, dao: QuizDao,
  attempts: ReturnType<typeof QuizAttemptsDao>, questions: QuestionsRepository,
) {

  const summarize = async (quiz: Quiz, canManage: boolean, studentId?: string) => {
    const latest = studentId ? attempts.findLatestStudentAttempt(quiz._id, studentId) : undefined;
    return {
      ...(canManage ? quiz : publicQuiz(quiz)),
      ...await questions.getQuestionSummary(quiz._id),
      canManage,
      latestAttempt: latest ? {
        score: latest.score,
        possiblePoints: latest.possiblePoints,
        submittedAt: latest.submittedAt,
        attemptNumber: latest.attemptNumber,
      } : null,
    };
  };

  const findInCourse = async (req: Request<{ courseId: string; quizId: string }>, res: Response) => {
    const quiz = await dao.findQuiz(req.params.quizId);
    if (!quiz || quiz.courseId !== req.params.courseId) {
      res.status(404).json({ message: "Quiz not found in this course." });
      return;
    }
    return quiz;
  };

  app.get(collectionPath, async (req, res) => {
    if (!await requireCourseAccess(req, res, access, req.params.courseId)) return;
    const user = req.currentUser!;
    const student = user.role === "STUDENT";
    const quizzes = await dao.findQuizzesForCourse(req.params.courseId);
    res.set("Cache-Control", "no-store").json({
      canManage: !student,
      quizzes: await Promise.all(quizzes.filter((quiz) => !student || quiz.published).map((quiz) =>
        summarize(quiz, !student, student ? user._id : undefined))),
    });
  });

  app.get(quizPath, async (req, res) => {
    if (!await requireCourseAccess(req, res, access, req.params.courseId)) return;
    const quiz = await findInCourse(req, res);
    if (!quiz) return;
    const user = req.currentUser!;
    const student = user.role === "STUDENT";
    if (student && !quiz.published) {
      res.status(404).json({ message: "Quiz not found in this course." });
      return;
    }
    res.set("Cache-Control", "no-store").json(await summarize(quiz, !student, student ? user._id : undefined));
  });

  app.post(collectionPath, async (req, res) => {
    if (!await requireCourseOwner(req, res, access, req.params.courseId)) return;
    const changes = readQuizChanges(req.body ?? {}, defaultQuizSettings);
    if (typeof changes === "string") {
      res.status(400).json({ message: changes });
      return;
    }
    const quiz = await dao.createQuiz(req.params.courseId, changes);
    res.status(201).json(await summarize(quiz, true));
  });

  app.put(quizPath, async (req, res) => {
    if (!await requireCourseOwner(req, res, access, req.params.courseId)) return;
    const quiz = await findInCourse(req, res);
    if (!quiz) return;
    const changes = readQuizChanges(req.body, quiz);
    if (typeof changes === "string") {
      res.status(400).json({ message: changes });
      return;
    }
    const saved = await dao.updateQuiz(quiz, changes);
    if (!saved) {
      res.status(409).json({ message: "This quiz changed. Reload it before saving again." });
      return;
    }
    res.json(await summarize(saved, true));
  });

  app.delete(quizPath, async (req, res) => {
    await dao.withQuizWrite(req.params.quizId, async () => {
      if (!await requireCourseOwner(req, res, access, req.params.courseId)) return;
      const quiz = await findInCourse(req, res);
      if (!quiz) return;
      // Keep the parent available for an authorized retry if cleanup fails.
      await questions.deleteQuestionsForQuiz(quiz._id);
      await attempts.deleteAttemptsForQuiz(quiz._id);
      if (!await dao.deleteQuiz(quiz)) {
        res.status(404).json({ message: "Quiz not found in this course." });
        return;
      }
      res.sendStatus(204);
    });
  });
}
