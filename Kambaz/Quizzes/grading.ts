import type {
  AttemptAnswer,
  QuizQuestion,
  QuizQuestionResult,
} from "./types";

const normalizeText = (value: string) => value.trim().toLocaleLowerCase();

const answersMatch = (answer: AttemptAnswer, expected: AttemptAnswer) => {
  if ("selectedChoiceId" in expected) {
    return (
      "selectedChoiceId" in answer &&
      answer.selectedChoiceId === expected.selectedChoiceId
    );
  }
  if ("booleanAnswer" in expected) {
    return (
      "booleanAnswer" in answer &&
      answer.booleanAnswer === expected.booleanAnswer
    );
  }
  return (
    "textAnswer" in answer &&
    normalizeText(answer.textAnswer) === normalizeText(expected.textAnswer)
  );
};

export function gradeAnswers({
  questions,
  answers,
  answerKey,
  showCorrectAnswers,
}: {
  questions: QuizQuestion[];
  answers: AttemptAnswer[];
  answerKey: AttemptAnswer[];
  showCorrectAnswers: boolean;
}): QuizQuestionResult[] {
  return questions.map((question) => {
    const answer = answers.find((item) => item.questionId === question._id);
    const expected = answerKey.find(
      (item) => item.questionId === question._id,
    );
    const correct = Boolean(answer && expected && answersMatch(answer, expected));

    return {
      questionId: question._id,
      correct,
      awardedPoints: correct ? question.points : 0,
      possiblePoints: question.points,
      answer: answer ?? null,
      correctAnswer: showCorrectAnswers ? expected : undefined,
    };
  });
}
