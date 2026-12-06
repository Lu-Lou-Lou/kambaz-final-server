export type QuizQuestionType =
  | "MULTIPLE_CHOICE"
  | "TRUE_FALSE"
  | "FILL_IN_BLANK";

export type QuizSettings = {
  title: string;
  description: string;
  quizType: "Graded Quiz" | "Practice Quiz" | "Graded Survey" | "Ungraded Survey";
  assignmentGroup: "Quizzes" | "Exams" | "Assignments" | "Project";
  published: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  dueAt: string | null;
  timeLimitMinutes: number | null;
  multipleAttempts: boolean;
  maxAttempts: number;
  shuffleAnswers: boolean;
  oneQuestionAtATime: boolean;
  lockQuestionsAfterAnswering: boolean;
  accessCodeRequired: boolean;
  accessCode: string | null;
  webcamRequired: boolean;
  showCorrectAnswers: boolean;
  showCorrectAnswersAt: string | null;
};

export type Quiz = QuizSettings & { _id: string; courseId: string };

export type PublicQuiz = Omit<Quiz, "accessCode">;

export type QuizChoice = {
  _id: string;
  text: string;
};

type QuestionBase = {
  _id: string;
  quizId: string;
  title: string;
  prompt: string;
  points: number;
};

export type QuizQuestion =
  | (QuestionBase & {
      type: "MULTIPLE_CHOICE";
      choices: QuizChoice[];
    })
  | (QuestionBase & {
      type: "TRUE_FALSE";
    })
  | (QuestionBase & {
      type: "FILL_IN_BLANK";
    });

export type AttemptAnswer =
  | {
      questionId: string;
      selectedChoiceId: string;
    }
  | {
      questionId: string;
      booleanAnswer: boolean;
    }
  | {
      questionId: string;
      textAnswer: string;
    };

export type QuizAnswerKey =
  | Exclude<AttemptAnswer, { textAnswer: string }>
  | { questionId: string; acceptedAnswers: string[]; ignoreCase: boolean };

export type QuizAttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "EXPIRED";

export type QuizQuestionResult = {
  questionId: string;
  correct: boolean;
  awardedPoints: number;
  possiblePoints: number;
  answer: AttemptAnswer | null;
  correctAnswer?: AttemptAnswer;
};

export type QuizAttempt = {
  _id: string;
  quizId: string;
  studentId: string;
  attemptNumber: number;
  status: QuizAttemptStatus;
  startedAt: string;
  submittedAt: string | null;
  answers: AttemptAnswer[];
  score: number | null;
  possiblePoints: number;
  questionResults: QuizQuestionResult[];
};

export type QuizEligibility = {
  canStart: boolean;
  reason: string | null;
  attemptsUsed: number;
  attemptsRemaining: number;
};

export type QuizTakePayload = {
  quiz: PublicQuiz;
  questions: QuizQuestion[];
  eligibility: QuizEligibility;
  activeAttempt: QuizAttempt | null;
};
