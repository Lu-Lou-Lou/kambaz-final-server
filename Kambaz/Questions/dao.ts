import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import type { QuizAnswerKey, QuizQuestion } from "../Quizzes/types";
import type { Question, QuestionDraft } from "./types";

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
  const fields = { _id, quizId, title, prompt, points };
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

export default function QuestionsDao(db: Database) {
  const questionsForQuiz = (quizId: string) =>
    db.quizQuestions.filter((question) => question.quizId === quizId);

  function findQuestionsForQuiz(quizId: string): Question[] {
    const keys = new Map(db.quizAnswerKeys.map((key) => [key.questionId, key]));
    return questionsForQuiz(quizId).flatMap((question) => {
      const teacherQuestion = toTeacherQuestion(question, keys.get(question._id));
      return teacherQuestion ? [teacherQuestion] : [];
    });
  }

  const findQuestion = (quizId: string, questionId: string) =>
    db.quizQuestions.find((question) => question._id === questionId && question.quizId === quizId);

  function createQuestion(quizId: string, draft: QuestionDraft) {
    const teacherQuestion: Question = { ...draft, quizId, _id: uuid() };
    const [question, key] = splitQuestion(teacherQuestion);
    db.quizQuestions.push(question);
    db.quizAnswerKeys.push(key);
    return teacherQuestion;
  }

  function replaceQuestion(current: QuizQuestion, draft: QuestionDraft) {
    const teacherQuestion: Question = { ...draft, _id: current._id, quizId: current.quizId };
    const [updated, key] = splitQuestion(teacherQuestion);
    db.quizQuestions = db.quizQuestions.map((question) => question === current ? updated : question);
    db.quizAnswerKeys = db.quizAnswerKeys.filter((answer) => answer.questionId !== current._id);
    db.quizAnswerKeys.push(key);
    return teacherQuestion;
  }

  function deleteQuestion(question: QuizQuestion) {
    db.quizQuestions = db.quizQuestions.filter((item) => item !== question);
    db.quizAnswerKeys = db.quizAnswerKeys.filter((answer) => answer.questionId !== question._id);
  }

  function getQuestionSummary(quizId: string) {
    const questions = questionsForQuiz(quizId);
    return {
      questionCount: questions.length,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
    };
  }

  return { findQuestionsForQuiz, findQuestion, createQuestion, replaceQuestion, deleteQuestion, getQuestionSummary };
}
