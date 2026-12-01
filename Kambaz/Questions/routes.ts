import type { Express, Request, Response } from "express";
import { requireCourseOwner, requireUser, type Database } from "../http";
import QuestionsDao from "./dao";
import { readQuestion } from "./validation";

const questionsPath = "/api/quizzes/:quizId/questions";
const questionPath = `${questionsPath}/:questionId`;

export default function QuestionRoutes(app: Express, db: Database) {
  const dao = QuestionsDao(db);

  function managedQuiz(req: Request<{ quizId: string }>, res: Response) {
    if (!requireUser(req, res)) return;
    const quiz = db.quizzes.find((quiz) => quiz._id === req.params.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (requireCourseOwner(req, res, db, quiz.courseId)) return quiz;
  }

  function findTarget(req: Request<{ quizId: string; questionId: string }>, res: Response) {
    const quiz = managedQuiz(req, res);
    if (!quiz) return;
    const question = dao.findQuestion(quiz._id, req.params.questionId);
    if (!question) res.status(404).json({ message: "Question not found for this quiz." });
    return question;
  }

  app.get(questionsPath, (req, res) => {
    const quiz = managedQuiz(req, res);
    if (!quiz) return;
    res.set("Cache-Control", "no-store").json(dao.findQuestionsForQuiz(quiz._id));
  });

  app.post(questionsPath, (req, res) => {
    const quiz = managedQuiz(req, res);
    if (!quiz) return;
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    res.status(201).json(dao.createQuestion(quiz._id, draft));
  });

  app.put(questionPath, (req, res) => {
    const target = findTarget(req, res);
    if (!target) return;
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    res.json(dao.replaceQuestion(target, draft));
  });

  app.delete(questionPath, (req, res) => {
    const target = findTarget(req, res);
    if (!target) return;
    dao.deleteQuestion(target);
    res.sendStatus(204);
  });
}
