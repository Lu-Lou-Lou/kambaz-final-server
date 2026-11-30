import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import type { AttemptAnswer, QuizAttempt } from "../Quizzes/types";

export default function QuizAttemptsDao(db: Database) {
  const findQuiz = (quizId: string) =>
    db.quizzes.find((quiz) => quiz._id === quizId);
  const findQuestions = (quizId: string) =>
    db.quizQuestions.filter((question) => question.quizId === quizId);
  const findAnswerKey = (quizId: string) => {
    const questionIds = new Set(
      findQuestions(quizId).map((question) => question._id),
    );
    return db.quizAnswerKeys.filter((answer) =>
      questionIds.has(answer.questionId),
    );
  };
  const findAttempt = (attemptId: string) =>
    db.quizAttempts.find((attempt) => attempt._id === attemptId);
  const findStudentAttempts = (quizId: string, studentId: string) =>
    db.quizAttempts.filter(
      (attempt) =>
        attempt.quizId === quizId && attempt.studentId === studentId,
    );
  const createAttempt = ({
    quizId,
    studentId,
    attemptNumber,
    possiblePoints,
    startedAt,
  }: {
    quizId: string;
    studentId: string;
    attemptNumber: number;
    possiblePoints: number;
    startedAt: string;
  }) => {
    const attempt: QuizAttempt = {
      _id: uuid(),
      quizId,
      studentId,
      attemptNumber,
      status: "IN_PROGRESS",
      startedAt,
      submittedAt: null,
      answers: [],
      score: null,
      possiblePoints,
      questionResults: [],
    };
    db.quizAttempts.push(attempt);
    return attempt;
  };
  const saveAnswers = (attempt: QuizAttempt, answers: AttemptAnswer[]) => {
    attempt.answers = answers;
    return attempt;
  };

  return {
    findQuiz,
    findQuestions,
    findAnswerKey,
    findAttempt,
    findStudentAttempts,
    createAttempt,
    saveAnswers,
  };
}
