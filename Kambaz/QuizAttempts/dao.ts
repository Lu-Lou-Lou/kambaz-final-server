import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import type {
  AttemptAnswer,
  QuizAnswerKey,
  QuizAttempt,
  QuizQuestion,
  QuizQuestionResult,
} from "../Quizzes/types";
import model from "./model";

type AttemptQuestions = { questions: QuizQuestion[]; answerKey: QuizAnswerKey[] };
type StoredQuizAttempt = QuizAttempt & AttemptQuestions;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isAttemptAnswer = (value: unknown): value is AttemptAnswer => {
  if (!isRecord(value) || !isString(value.questionId)) return false;
  const answerFields = [
    isString(value.selectedChoiceId),
    typeof value.booleanAnswer === "boolean",
    isString(value.textAnswer),
  ];
  return answerFields.filter(Boolean).length === 1;
};

const isQuestion = (value: unknown): value is QuizQuestion => {
  if (
    !isRecord(value) ||
    !isString(value._id) ||
    !isString(value.quizId) ||
    !isString(value.title) ||
    !isString(value.prompt) ||
    !isNumber(value.points)
  ) return false;
  if (value.type === "TRUE_FALSE" || value.type === "FILL_IN_BLANK") return true;
  return value.type === "MULTIPLE_CHOICE" &&
    Array.isArray(value.choices) &&
    value.choices.every((choice) =>
      isRecord(choice) && isString(choice._id) && isString(choice.text));
};

const isAnswerKey = (value: unknown): value is QuizAnswerKey => {
  if (isAttemptAnswer(value)) return true;
  return isRecord(value) &&
    isString(value.questionId) &&
    Array.isArray(value.acceptedAnswers) &&
    value.acceptedAnswers.every(isString) &&
    typeof value.ignoreCase === "boolean";
};

const isQuestionResult = (value: unknown): value is QuizQuestionResult =>
  isRecord(value) &&
  isString(value.questionId) &&
  typeof value.correct === "boolean" &&
  isNumber(value.awardedPoints) &&
  isNumber(value.possiblePoints) &&
  (value.answer === null || isAttemptAnswer(value.answer)) &&
  (value.correctAnswer === undefined || isAttemptAnswer(value.correctAnswer));

const readArray = <T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
): T[] | undefined => {
  if (!Array.isArray(value) || !value.every(isItem)) return;
  return value.filter(isItem);
};

const readStoredAttempt = (payload: string): StoredQuizAttempt | undefined => {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return;
  }
  if (
    !isRecord(value) ||
    !isString(value._id) ||
    !isString(value.quizId) ||
    !isString(value.studentId) ||
    !isNumber(value.attemptNumber) ||
    !Number.isSafeInteger(value.attemptNumber) ||
    value.attemptNumber < 1 ||
    (value.status !== "IN_PROGRESS" &&
      value.status !== "SUBMITTED" &&
      value.status !== "EXPIRED") ||
    !isString(value.startedAt) ||
    (value.submittedAt !== null && !isString(value.submittedAt)) ||
    (value.score !== null && !isNumber(value.score)) ||
    !isNumber(value.possiblePoints)
  ) return;
  const answers = readArray(value.answers, isAttemptAnswer);
  const questionResults = readArray(value.questionResults, isQuestionResult);
  const questions = readArray(value.questions, isQuestion);
  const answerKey = readArray(value.answerKey, isAnswerKey);
  if (!answers || !questionResults || !questions || !answerKey) return;
  return {
    _id: value._id,
    quizId: value.quizId,
    studentId: value.studentId,
    attemptNumber: value.attemptNumber,
    status: value.status,
    startedAt: value.startedAt,
    submittedAt: value.submittedAt,
    answers,
    score: value.score,
    possiblePoints: value.possiblePoints,
    questionResults,
    questions,
    answerKey,
  };
};

const storedPayload = (attempt: QuizAttempt, snapshot: AttemptQuestions) =>
  JSON.stringify({ ...attempt, ...snapshot } satisfies StoredQuizAttempt);

type CompletedAttemptChanges = Pick<
  QuizAttempt,
  "status" | "submittedAt" | "answers" | "score" | "questionResults"
>;

export default function QuizAttemptsDao(db: Database, persistent = false) {
  const attemptQuestions = new Map<string, AttemptQuestions>();

  const initialize = async () => {
    if (!persistent) return;
    const records = await model.find().lean();
    db.quizAttempts = records.map((record) => {
      const stored = readStoredAttempt(record.payload);
      if (
        !stored ||
        stored._id !== record._id ||
        stored.quizId !== record.quizId ||
        stored.studentId !== record.studentId ||
        stored.attemptNumber !== record.attemptNumber ||
        stored.status !== record.status
      ) {
        throw new Error(`Quiz attempt ${record._id} has invalid stored data.`);
      }
      const { questions, answerKey, ...attempt } = stored;
      if (attempt.status === "IN_PROGRESS") {
        attemptQuestions.set(attempt._id, { questions, answerKey });
      }
      return attempt;
    });
  };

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
  const deleteAttemptsForQuiz = async (quizId: string) => {
    if (persistent) await model.deleteMany({ quizId });
    for (const attempt of db.quizAttempts) {
      if (attempt.quizId === quizId) releaseAttemptQuestions(attempt);
    }
    db.quizAttempts = db.quizAttempts.filter((attempt) => attempt.quizId !== quizId);
  };
  const createAttempt = async ({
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
    const snapshot = structuredClone(questionSnapshot);
    if (persistent) {
      await model.create({
        _id: attempt._id,
        quizId: attempt.quizId,
        studentId: attempt.studentId,
        attemptNumber: attempt.attemptNumber,
        status: attempt.status,
        payload: storedPayload(attempt, snapshot),
      });
    }
    attemptQuestions.set(attempt._id, snapshot);
    db.quizAttempts.push(attempt);
    return attempt;
  };
  const saveAnswers = async (attempt: QuizAttempt, answers: AttemptAnswer[]) => {
    if (persistent) {
      const nextAttempt = { ...attempt, answers };
      const result = await model.updateOne(
        { _id: attempt._id, status: "IN_PROGRESS" },
        { $set: { payload: storedPayload(nextAttempt, getAttemptQuestions(attempt)) } },
      );
      if (!result.matchedCount) return;
    }
    attempt.answers = answers;
    return attempt;
  };
  const completeAttempt = async (
    attempt: QuizAttempt,
    changes: CompletedAttemptChanges,
  ) => {
    if (persistent) {
      const completed = { ...attempt, ...changes };
      const result = await model.updateOne(
        { _id: attempt._id, status: "IN_PROGRESS" },
        {
          $set: {
            status: completed.status,
            payload: storedPayload(completed, getAttemptQuestions(attempt)),
          },
        },
      );
      if (!result.matchedCount) return;
    }
    Object.assign(attempt, changes);
    releaseAttemptQuestions(attempt);
    return attempt;
  };

  return {
    initialize,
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
    completeAttempt,
  };
}
