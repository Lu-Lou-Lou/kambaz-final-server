import type { Express, Request, Response } from "express";
import { requireFaculty, type Database } from "../http";
import QuestionsDao from "./dao";
import { readQuestion } from "./validation";

const questionsPath = "/api/quizzes/:quizId/questions";
const questionPath = `${questionsPath}/:questionId`;

export default function QuestionRoutes(app: Express, db: Database) {
  const dao = QuestionsDao(db);

  function findTarget(req: Request<{ quizId: string; questionId: string }>, res: Response) {
    const question = dao.findQuestion(req.params.quizId, req.params.questionId);
    if (!question) res.status(404).json({ message: "Question not found for this quiz." });
    return question;
  }

  app.get(questionsPath, (req, res) => {
    if (!requireFaculty(req, res)) return;
    res.set("Cache-Control", "no-store").json(dao.findQuestionsForQuiz(req.params.quizId));
  });

  app.post(questionsPath, (req, res) => {
    if (!requireFaculty(req, res)) return;
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    res.status(201).json(dao.createQuestion(req.params.quizId, draft));
  });

  app.put(questionPath, (req, res) => {
    if (!requireFaculty(req, res)) return;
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
    if (!requireFaculty(req, res)) return;
    const target = findTarget(req, res);
    if (!target) return;
    dao.deleteQuestion(target);
    res.sendStatus(204);
  });
}
