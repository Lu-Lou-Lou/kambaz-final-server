import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import type { AttemptAnswer, QuizAnswerKey, QuizAttempt, QuizQuestion } from "../Quizzes/types";

type AttemptQuestions = { questions: QuizQuestion[]; answerKey: QuizAnswerKey[] };

export default function QuizAttemptsDao(db: Database) {
  const attemptQuestions = new Map<string, AttemptQuestions>();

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
  const getAttemptQuestions = (attempt: QuizAttempt) => attemptQuestions.get(attempt._id) ?? {
    questions: findQuestions(attempt.quizId),
    answerKey: findAnswerKey(attempt.quizId),
  };
  const releaseAttemptQuestions = (attempt: QuizAttempt) => {
    attemptQuestions.delete(attempt._id);
  };
  const findAttempt = (attemptId: string) =>
    db.quizAttempts.find((attempt) => attempt._id === attemptId);
  const findStudentAttempts = (quizId: string, studentId: string) =>
    db.quizAttempts.filter(
      (attempt) =>
        attempt.quizId === quizId && attempt.studentId === studentId,
    );
  const findLatestStudentAttempt = (quizId: string, studentId: string) =>
    findStudentAttempts(quizId, studentId)
      .filter((attempt) => attempt.status === "SUBMITTED" || attempt.status === "EXPIRED")
      .sort((left, right) => right.attemptNumber - left.attemptNumber)[0];
  const deleteAttemptsForQuiz = (quizId: string) => {
    for (const attempt of db.quizAttempts) {
      if (attempt.quizId === quizId) releaseAttemptQuestions(attempt);
    }
    db.quizAttempts = db.quizAttempts.filter((attempt) => attempt.quizId !== quizId);
  };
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
  }, questionSnapshot: AttemptQuestions) => {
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
    attemptQuestions.set(attempt._id, structuredClone(questionSnapshot));
    db.quizAttempts.push(attempt);
    return attempt;
  };
  const saveAnswers = (attempt: QuizAttempt, answers: AttemptAnswer[]) => {
    attempt.answers = answers;
    return attempt;
  };

  return {
    findQuestions,
    findAnswerKey,
    getAttemptQuestions,
    releaseAttemptQuestions,
    findAttempt,
    findStudentAttempts,
    findLatestStudentAttempt,
    deleteAttemptsForQuiz,
    createAttempt,
    saveAnswers,
  };
}
