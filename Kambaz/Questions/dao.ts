import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import { gradeQuiz, toStudentQuestion, type Question, type QuestionDraft, type QuizAnswers } from "./grading";

export default function QuestionsDao(db: Database) {
  const findQuestionsForQuiz = (quizId: string) =>
    db.questions.filter((question) => question.quizId === quizId);

  const findQuestion = (quizId: string, questionId: string) =>
    db.questions.find(({ _id, quizId: parentQuizId }) => _id === questionId && parentQuizId === quizId);

  const createQuestion = (quizId: string, draft: QuestionDraft) => {
    const question: Question = { ...draft, quizId, _id: uuid() };
    db.questions.push(question);
    return question;
  };

  const replaceQuestion = (question: Question, draft: QuestionDraft) => {
    const updated: Question = { ...draft, _id: question._id, quizId: question.quizId };
    db.questions = db.questions.map((item) => item === question ? updated : item);
    return updated;
  };

  const deleteQuestion = (question: Question) => {
    db.questions = db.questions.filter((item) => item !== question);
  };

  function getQuestionSummary(quizId: string) {
    const questions = findQuestionsForQuiz(quizId);
    return {
      questionCount: questions.length,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
    };
  }

  const findStudentQuestionsForQuiz = (quizId: string) =>
    findQuestionsForQuiz(quizId).map(toStudentQuestion);

  const gradeQuizForQuiz = (quizId: string, answers: QuizAnswers) =>
    gradeQuiz(findQuestionsForQuiz(quizId), answers);

  return {
    findQuestionsForQuiz,
    findQuestion,
    createQuestion,
    replaceQuestion,
    deleteQuestion,
    getQuestionSummary,
    findStudentQuestionsForQuiz,
    gradeQuizForQuiz,
  };
}
