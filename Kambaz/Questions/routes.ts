import type { Express, Request, Response } from "express";
import { requireCourseOwner, requireUser, type Database } from "../http";
import type { QuizDao } from "../Quizzes/dao";
import type { Quiz } from "../Quizzes/types";
import QuestionsDao from "./dao";
import { readQuestion } from "./validation";

const questionsPath = "/api/quizzes/:quizId/questions";
const questionPath = `${questionsPath}/:questionId`;

export default function QuestionRoutes(app: Express, db: Database, quizzes: QuizDao) {
  const dao = QuestionsDao(db);

  async function managedQuiz(req: Request<{ quizId: string }>, res: Response) {
    if (!requireUser(req, res)) return;
    const quiz = await quizzes.findQuiz(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (requireCourseOwner(req, res, db, quiz.courseId)) return quiz;
  }

  function findTarget(quiz: Quiz, questionId: string, res: Response) {
    const question = dao.findQuestion(quiz._id, questionId);
    if (!question) res.status(404).json({ message: "Question not found for this quiz." });
    return question;
  }

  app.get(questionsPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    res.set("Cache-Control", "no-store").json(dao.findQuestionsForQuiz(quiz._id));
  });

  app.post(questionsPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    res.status(201).json(dao.createQuestion(quiz._id, draft));
  });

  app.put(questionPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    const target = findTarget(quiz, req.params.questionId, res);
    if (!target) return;
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    res.json(dao.replaceQuestion(target, draft));
  });

  app.delete(questionPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    const target = findTarget(quiz, req.params.questionId, res);
    if (!target) return;
    dao.deleteQuestion(target);
    res.sendStatus(204);
  });
}
