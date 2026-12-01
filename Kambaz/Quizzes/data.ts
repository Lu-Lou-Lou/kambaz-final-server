import type { Quiz, QuizAnswerKey, QuizAttempt, QuizQuestion } from "./types";

export const quizzes: Quiz[] = [
  {
    _id: "QZ101",
    courseId: "1234",
    title: "Quiz 1: Web Development Foundations",
    description: "D-owned integration quiz for the first complete attempt flow.",
    published: true,
    availableFrom: null,
    availableUntil: null,
    dueAt: null,
    timeLimitMinutes: 20,
    multipleAttempts: true,
    maxAttempts: 2,
    shuffleAnswers: false,
    oneQuestionAtATime: false,
    lockQuestionsAfterAnswering: false,
    accessCodeRequired: false,
    accessCode: null,
    showCorrectAnswers: true,
  },
];

export const quizQuestions: QuizQuestion[] = [
  {
    _id: "QZ101-Q1",
    quizId: "QZ101",
    type: "MULTIPLE_CHOICE",
    title: "Question 1",
    prompt: "Which library is used to build the current Kambaz user interface?",
    points: 4,
    choices: [
      { _id: "QZ101-Q1-C1", text: "Express" },
      { _id: "QZ101-Q1-C2", text: "React" },
      { _id: "QZ101-Q1-C3", text: "MongoDB" },
    ],
  },
  {
    _id: "QZ101-Q2",
    quizId: "QZ101",
    type: "TRUE_FALSE",
    title: "Question 2",
    prompt: "A submitted quiz attempt must not be editable.",
    points: 2,
  },
  {
    _id: "QZ101-Q3",
    quizId: "QZ101",
    type: "FILL_IN_BLANK",
    title: "Question 3",
    prompt: "Fill in the blank: Kambaz is a learning management _____.",
    points: 4,
  },
];

export const quizAnswerKeys: QuizAnswerKey[] = [
  { questionId: "QZ101-Q1", selectedChoiceId: "QZ101-Q1-C2" },
  { questionId: "QZ101-Q2", booleanAnswer: true },
  { questionId: "QZ101-Q3", acceptedAnswers: ["system"], ignoreCase: true },
];

export const quizAttempts: QuizAttempt[] = [];
