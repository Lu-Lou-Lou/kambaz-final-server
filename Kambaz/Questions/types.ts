type QuestionFields = {
  title: string;
  prompt: string;
  points: number;
};

export type QuestionOption = { id: string; text: string };

export type QuestionDraft = QuestionFields & (
  | { type: "multiple-choice"; options: QuestionOption[]; correctOptionId: string }
  | { type: "true-false"; correctAnswer: boolean }
  | { type: "fill-in-the-blank"; acceptedAnswers: string[]; ignoreCase: boolean }
);

export type Question = QuestionDraft & { _id: string; quizId: string };
