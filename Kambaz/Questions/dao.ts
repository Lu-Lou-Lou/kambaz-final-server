import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import type { QuizAnswerKey, QuizQuestion } from "../Quizzes/types";
import type { Question, QuestionDraft } from "./types";
import { sanitizeQuestionPrompt } from "./validation";
import model, { type StoredQuestion } from "./model";

function splitQuestion(teacherQuestion: Question): [QuizQuestion, QuizAnswerKey] {
  const { _id, quizId, title, prompt, points } = teacherQuestion;
  const fields = { _id, quizId, title, prompt, points };
  switch (teacherQuestion.type) {
    case "multiple-choice":
      return [
        {
          ...fields,
          type: "MULTIPLE_CHOICE",
          choices: teacherQuestion.options.map(({ id, text }) => ({ _id: id, text })),
        },
        { questionId: _id, selectedChoiceId: teacherQuestion.correctOptionId },
      ];
    case "true-false":
      return [
        { ...fields, type: "TRUE_FALSE" },
        { questionId: _id, booleanAnswer: teacherQuestion.correctAnswer },
      ];
    case "fill-in-the-blank":
      return [
        { ...fields, type: "FILL_IN_BLANK" },
        {
          questionId: _id,
          acceptedAnswers: teacherQuestion.acceptedAnswers,
          ignoreCase: teacherQuestion.ignoreCase,
        },
      ];
  }
}

function toTeacherQuestion(question: QuizQuestion, key: QuizAnswerKey | undefined): Question | undefined {
  const { _id, quizId, title, prompt, points } = question;
  const fields = { _id, quizId, title, prompt: sanitizeQuestionPrompt(prompt), points };
  switch (question.type) {
    case "MULTIPLE_CHOICE":
      if (key && "selectedChoiceId" in key) {
        return {
          ...fields,
          type: "multiple-choice",
          options: question.choices.map(({ _id, text }) => ({ id: _id, text })),
          correctOptionId: key.selectedChoiceId,
        };
      }
      break;
    case "TRUE_FALSE":
      if (key && "booleanAnswer" in key) {
        return { ...fields, type: "true-false", correctAnswer: key.booleanAnswer };
      }
      break;
    case "FILL_IN_BLANK":
      if (key && "acceptedAnswers" in key) {
        return {
          ...fields,
          type: "fill-in-the-blank",
          acceptedAnswers: key.acceptedAnswers,
          ignoreCase: key.ignoreCase,
        };
      }
      break;
  }
}

export function studentQuestion(question: QuizQuestion | StoredQuestion): QuizQuestion {
  const { _id, quizId, title, prompt, points, type } = question;
  const fields = { _id, quizId, title, prompt: sanitizeQuestionPrompt(prompt), points };
  if (type === "MULTIPLE_CHOICE") {
    return { ...fields, type, choices: (question.choices ?? []).map(({ _id, text }) => ({ _id, text })) };
  }
  return { ...fields, type };
}

export default function QuestionsDao(db: Database, persistent: boolean) {
  let lastOrder = 0;
  const liveQuestions = (quizId: string) => db.quizQuestions.filter((question) => question.quizId === quizId);
  const queryQuestions = (quizId: string) => model.find({ quizId }).sort({ order: 1, _id: 1 });

  async function findStudentQuestions(quizId: string): Promise<QuizQuestion[]> {
    const questions = persistent
      ? await queryQuestions(quizId).select("_id quizId type title prompt points choices").lean()
      : liveQuestions(quizId);
    return questions.map(studentQuestion);
  }

  async function getQuestionSnapshot(quizId: string) {
    if (persistent) {
      const records = await queryQuestions(quizId).select("+answerKey").lean();
      return {
        questions: records.map(studentQuestion),
        answerKey: records.map((record) => record.answerKey),
      };
    }
    const questions = liveQuestions(quizId).map(studentQuestion);
    const ids = new Set(questions.map((question) => question._id));
    return { questions, answerKey: db.quizAnswerKeys.filter((key) => ids.has(key.questionId)) };
  }

  async function findQuestionsForQuiz(quizId: string): Promise<Question[]> {
    const { questions, answerKey } = await getQuestionSnapshot(quizId);
    const keys = new Map(answerKey.map((key) => [key.questionId, key]));
    return questions.flatMap((question) => {
      const teacherQuestion = toTeacherQuestion(question, keys.get(question._id));
      return teacherQuestion ? [teacherQuestion] : [];
    });
  }

  async function createQuestion(quizId: string, draft: QuestionDraft) {
    const teacherQuestion: Question = { ...draft, quizId, _id: uuid() };
    const [question, key] = splitQuestion(teacherQuestion);
    if (persistent) {
      lastOrder = Math.max(Date.now(), lastOrder + 1);
      await model.create({ ...question, answerKey: key, order: lastOrder });
    } else {
      db.quizQuestions.push(question);
      db.quizAnswerKeys.push(key);
    }
    return teacherQuestion;
  }

  async function replaceQuestion(quizId: string, questionId: string, draft: QuestionDraft) {
    const teacherQuestion: Question = { ...draft, _id: questionId, quizId };
    const [updated, key] = splitQuestion(teacherQuestion);
    if (persistent) {
      const { _id, ...fields } = updated;
      const result = await model.updateOne({ _id: questionId, quizId }, {
        $set: { ...fields, answerKey: key },
        ...(updated.type === "MULTIPLE_CHOICE" ? {} : { $unset: { choices: 1 } }),
      });
      if (!result.matchedCount) return;
    } else {
      const index = db.quizQuestions.findIndex((item) => item._id === questionId && item.quizId === quizId);
      if (index === -1) return;
      db.quizQuestions[index] = updated;
      db.quizAnswerKeys = db.quizAnswerKeys.filter((answer) => answer.questionId !== questionId);
      db.quizAnswerKeys.push(key);
    }
    return teacherQuestion;
  }

  async function deleteQuestion(quizId: string, questionId: string) {
    if (persistent) return Boolean((await model.deleteOne({ _id: questionId, quizId })).deletedCount);
    const index = db.quizQuestions.findIndex((item) => item._id === questionId && item.quizId === quizId);
    if (index === -1) return false;
    db.quizQuestions.splice(index, 1);
    db.quizAnswerKeys = db.quizAnswerKeys.filter((answer) => answer.questionId !== questionId);
    return true;
  }

  async function deleteQuestionsForQuiz(quizId: string) {
    if (persistent) {
      await model.deleteMany({ quizId });
    } else {
      const ids = new Set(liveQuestions(quizId).map((question) => question._id));
      db.quizQuestions = db.quizQuestions.filter((question) => question.quizId !== quizId);
      db.quizAnswerKeys = db.quizAnswerKeys.filter((key) => !ids.has(key.questionId));
    }
  }

  async function getQuestionSummary(quizId: string) {
    const questions = persistent ? await model.find({ quizId }).select("points").lean() : liveQuestions(quizId);
    return {
      questionCount: questions.length,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
    };
  }

  return {
    findStudentQuestions, getQuestionSnapshot, findQuestionsForQuiz, createQuestion,
    replaceQuestion, deleteQuestion, deleteQuestionsForQuiz, getQuestionSummary,
    async hasQuestion(quizId: string, questionId: string) {
      return persistent ? Boolean(await model.exists({ _id: questionId, quizId }))
        : liveQuestions(quizId).some((question) => question._id === questionId);
    },
  };
}

export type QuestionsRepository = ReturnType<typeof QuestionsDao>;
