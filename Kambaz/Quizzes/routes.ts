import type { Express, Request, Response } from "express";
import { requireCourseAccess, requireCourseOwner, type Database } from "../http";
import QuestionsDao from "../Questions/dao";
import type QuizAttemptsDao from "../QuizAttempts/dao";
import type { QuizDao } from "./dao";
import { defaultQuizSettings, publicQuiz, readQuizChanges } from "./settings";
import type { Quiz } from "./types";

const collectionPath = "/api/courses/:courseId/quizzes";
const quizPath = `${collectionPath}/:quizId`;

export default function QuizRoutes(
  app: Express, db: Database, dao: QuizDao, attempts: ReturnType<typeof QuizAttemptsDao>,
) {
  const questions = QuestionsDao(db);

  const summarize = (quiz: Quiz, canManage: boolean, studentId?: string) => {
    const latest = studentId ? attempts.findLatestStudentAttempt(quiz._id, studentId) : undefined;
    return {
      ...(canManage ? quiz : publicQuiz(quiz)),
      ...questions.getQuestionSummary(quiz._id),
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
    if (!requireCourseAccess(req, res, db, req.params.courseId)) return;
    const user = req.session.currentUser!;
    const student = user.role === "STUDENT";
    const quizzes = await dao.findQuizzesForCourse(req.params.courseId);
    res.set("Cache-Control", "no-store").json({
      canManage: !student,
      quizzes: quizzes.filter((quiz) => !student || quiz.published).map((quiz) =>
        summarize(quiz, !student, student ? user._id : undefined)),
    });
  });

  app.get(quizPath, async (req, res) => {
    if (!requireCourseAccess(req, res, db, req.params.courseId)) return;
    const quiz = await findInCourse(req, res);
    if (!quiz) return;
    const user = req.session.currentUser!;
    const student = user.role === "STUDENT";
    if (student && !quiz.published) {
      res.status(404).json({ message: "Quiz not found in this course." });
      return;
    }
    res.set("Cache-Control", "no-store").json(summarize(quiz, !student, student ? user._id : undefined));
  });

  app.post(collectionPath, async (req, res) => {
    if (!requireCourseOwner(req, res, db, req.params.courseId)) return;
    const changes = readQuizChanges(req.body ?? {}, defaultQuizSettings);
    if (typeof changes === "string") {
      res.status(400).json({ message: changes });
      return;
    }
    const quiz = await dao.createQuiz(req.params.courseId, changes);
    res.status(201).json(summarize(quiz, true));
  });

  app.put(quizPath, async (req, res) => {
    if (!requireCourseOwner(req, res, db, req.params.courseId)) return;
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
    res.json(summarize(saved, true));
  });

  app.delete(quizPath, async (req, res) => {
    if (!requireCourseOwner(req, res, db, req.params.courseId)) return;
    const quiz = await findInCourse(req, res);
    if (!quiz) return;
    if (!await dao.deleteQuiz(quiz)) {
      res.status(404).json({ message: "Quiz not found in this course." });
      return;
    }
    attempts.deleteAttemptsForQuiz(quiz._id);
    res.sendStatus(204);
  });
}
