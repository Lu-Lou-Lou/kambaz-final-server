import type { Express, Request, Response } from "express";
import { requireCourseOwner, requireUser, type CourseAuthorization } from "../http";
import type { QuizDao } from "../Quizzes/dao";
import type { QuestionsRepository } from "./dao";
import { readQuestion } from "./validation";

const questionsPath = "/api/quizzes/:quizId/questions";
const questionPath = `${questionsPath}/:questionId`;

export default function QuestionRoutes(app: Express, access: CourseAuthorization, quizzes: QuizDao, dao: QuestionsRepository) {

  async function managedQuiz(req: Request<{ quizId: string }>, res: Response) {
    if (!requireUser(req, res)) return;
    const quiz = await quizzes.findQuiz(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }
    if (await requireCourseOwner(req, res, access, quiz.courseId)) return quiz;
  }

  app.get(questionsPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    res.set("Cache-Control", "no-store").json(await dao.findQuestionsForQuiz(quiz._id));
  });

  app.post(questionsPath, async (req, res) => {
    await quizzes.withQuizWrite(req.params.quizId, async () => {
      const quiz = await managedQuiz(req, res);
      if (!quiz) return;
      const draft = readQuestion(req.body);
      if (typeof draft === "string") {
        res.status(400).json({ message: draft });
        return;
      }
      res.status(201).json(await dao.createQuestion(quiz._id, draft));
    });
  });

  app.put(questionPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    if (!await dao.hasQuestion(quiz._id, req.params.questionId)) {
      res.status(404).json({ message: "Question not found for this quiz." });
      return;
    }
    const draft = readQuestion(req.body);
    if (typeof draft === "string") {
      res.status(400).json({ message: draft });
      return;
    }
    const updated = await dao.replaceQuestion(quiz._id, req.params.questionId, draft);
    if (updated) res.json(updated);
    else res.status(404).json({ message: "Question not found for this quiz." });
  });

  app.delete(questionPath, async (req, res) => {
    const quiz = await managedQuiz(req, res);
    if (!quiz) return;
    if (await dao.deleteQuestion(quiz._id, req.params.questionId)) res.sendStatus(204);
    else res.status(404).json({ message: "Question not found for this quiz." });
  });
}
