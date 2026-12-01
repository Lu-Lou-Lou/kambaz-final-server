type QuestionFields = {
  title: string;
  prompt: string;
  points: number;
};

type QuestionIdentity = { _id: string; quizId: string };

export type QuestionOption = { id: string; text: string };

export type QuestionDraft = QuestionFields & (
  | {
      type: "multiple-choice";
      options: QuestionOption[];
      correctOptionId: string;
    }
  | {
      type: "true-false";
      correctAnswer: boolean;
    }
  | {
      type: "fill-in-the-blank";
      acceptedAnswers: string[];
      ignoreCase: boolean;
    }
);

export type Question = QuestionIdentity & QuestionDraft;

export type StudentQuestion = QuestionIdentity & QuestionFields & (
  | { type: "multiple-choice"; options: QuestionOption[] }
  | { type: "true-false" | "fill-in-the-blank" }
);

export type QuizAnswers = Readonly<Partial<Record<string, string | boolean>>>;

export function toStudentQuestion(question: Question): StudentQuestion {
  const { _id, quizId, title, prompt, points, type } = question;
  const fields = { _id, quizId, title, prompt, points };

  if (type === "multiple-choice") {
    const options = question.options.map(({ id, text }) => ({ id, text }));
    return { ...fields, type, options };
  }

  return { ...fields, type };
}

function isCorrect(question: Question, answer: string | boolean | undefined): boolean {
  switch (question.type) {
    case "multiple-choice":
      return answer === question.correctOptionId;

    case "true-false":
      return answer === question.correctAnswer;

    case "fill-in-the-blank": {
      if (typeof answer !== "string" || answer.trim() === "") return false;
      const { acceptedAnswers, ignoreCase } = question;
      const normalize = (value: string) => {
        const trimmed = value.trim();
        return ignoreCase ? trimmed.toLowerCase() : trimmed;
      };
      const submitted = normalize(answer);
      return acceptedAnswers.some((accepted) => normalize(accepted) === submitted);
    }
  }
}

export function gradeQuiz(questions: readonly Question[], answers: QuizAnswers) {
  const results = questions.map((question) => {
    const correct = isCorrect(question, answers[question._id]);
    return {
      questionId: question._id,
      correct,
      pointsEarned: correct ? question.points : 0,
    };
  });
  const totalScore = results.reduce((total, result) => total + result.pointsEarned, 0);
  return { results, totalScore };
}
