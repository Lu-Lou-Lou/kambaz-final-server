import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import model from "./model";
import { defaultQuizSettings } from "./settings";
import type { Quiz, QuizSettings } from "./types";

export default function QuizzesDao(db: Database, persistent: boolean) {
  const findQuizzesForCourse = async (courseId: string) => {
    const quizzes = persistent
      ? await model.find({ courseId }).lean()
      : db.quizzes.filter((quiz) => quiz.courseId === courseId);
    return quizzes.map((quiz) => ({ ...defaultQuizSettings, ...quiz }));
  };

  const findQuiz = async (quizId: string) => {
    const quiz = persistent
      ? await model.findById(quizId).lean()
      : db.quizzes.find((item) => item._id === quizId);
    return quiz ? { ...defaultQuizSettings, ...quiz } : undefined;
  };

  const createQuiz = async (courseId: string, changes: Partial<QuizSettings>) => {
    const quiz = { ...defaultQuizSettings, ...changes, _id: uuid(), courseId };
    if (persistent) await model.create(quiz);
    else db.quizzes.push(quiz);
    return quiz;
  };

  const updateQuiz = async (quiz: Quiz, changes: Partial<QuizSettings>) => {
    const dates = { availableFrom: quiz.availableFrom, availableUntil: quiz.availableUntil };
    const changesAvailability = "availableFrom" in changes || "availableUntil" in changes;
    if (persistent) {
      const filter = { _id: quiz._id, courseId: quiz.courseId, ...(changesAvailability ? dates : {}) };
      if (Object.keys(changes).length) {
        const result = await model.updateOne(filter, { $set: changes });
        if (!result.matchedCount) return;
      }
    } else {
      const stored = db.quizzes.find((item) => item._id === quiz._id);
      if (!stored || (changesAvailability &&
        (stored.availableFrom !== dates.availableFrom || stored.availableUntil !== dates.availableUntil))) return;
      Object.assign(stored, changes);
    }
    return findQuiz(quiz._id);
  };

  const deleteQuiz = async (quiz: Quiz) => {
    if (persistent) {
      const result = await model.deleteOne({ _id: quiz._id, courseId: quiz.courseId });
      if (!result.deletedCount) return false;
    } else {
      const index = db.quizzes.findIndex((item) => item._id === quiz._id);
      if (index === -1) return false;
      db.quizzes.splice(index, 1);
    }
    const questionIds = new Set(db.quizQuestions.filter((question) => question.quizId === quiz._id)
      .map((question) => question._id));
    db.quizQuestions = db.quizQuestions.filter((question) => question.quizId !== quiz._id);
    db.quizAnswerKeys = db.quizAnswerKeys.filter((answer) => !questionIds.has(answer.questionId));
    return true;
  };

  return { findQuizzesForCourse, findQuiz, createQuiz, updateQuiz, deleteQuiz };
}

export type QuizDao = ReturnType<typeof QuizzesDao>;
