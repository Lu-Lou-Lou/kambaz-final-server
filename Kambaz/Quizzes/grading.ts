import type {
  AttemptAnswer,
  QuizAnswerKey,
  QuizQuestion,
  QuizQuestionResult,
} from "./types";

const normalizeText = (value: string, ignoreCase: boolean) => {
  const trimmed = value.trim();
  return ignoreCase ? trimmed.toLocaleLowerCase() : trimmed;
};

const answersMatch = (answer: AttemptAnswer, expected: QuizAnswerKey) => {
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
  if (!("textAnswer" in answer)) return false;
  const submitted = normalizeText(answer.textAnswer, expected.ignoreCase);
  return submitted !== "" && expected.acceptedAnswers.some(
    (accepted) => normalizeText(accepted, expected.ignoreCase) === submitted,
  );
};

function reportedAnswer(expected: QuizAnswerKey | undefined): AttemptAnswer | undefined {
  if (!expected || !("acceptedAnswers" in expected)) return expected;
  const textAnswer = expected.acceptedAnswers[0];
  return textAnswer === undefined ? undefined : { questionId: expected.questionId, textAnswer };
}

export function gradeAnswers({
  questions,
  answers,
  answerKey,
  showCorrectAnswers,
}: {
  questions: QuizQuestion[];
  answers: AttemptAnswer[];
  answerKey: QuizAnswerKey[];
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
      correctAnswer: showCorrectAnswers ? reportedAnswer(expected) : undefined,
    };
  });
}
