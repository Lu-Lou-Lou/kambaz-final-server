import sanitizeHtml from "sanitize-html";
import type { Quiz, QuizSettings } from "./types";

export const quizTypes = ["Graded Quiz", "Practice Quiz", "Graded Survey", "Ungraded Survey"] as const;
export const assignmentGroups = ["Quizzes", "Exams", "Assignments", "Project"] as const;

export const defaultQuizSettings: QuizSettings = {
  title: "New Quiz",
  description: "",
  quizType: "Graded Quiz",
  assignmentGroup: "Quizzes",
  published: false,
  availableFrom: null,
  availableUntil: null,
  dueAt: null,
  timeLimitMinutes: 20,
  multipleAttempts: false,
  maxAttempts: 1,
  shuffleAnswers: true,
  oneQuestionAtATime: true,
  lockQuestionsAfterAnswering: false,
  webcamRequired: false,
  accessCodeRequired: false,
  accessCode: null,
  showCorrectAnswers: false,
  showCorrectAnswersAt: null,
};

const booleanFields = [
  "published", "multipleAttempts", "shuffleAnswers", "oneQuestionAtATime",
  "lockQuestionsAfterAnswering", "webcamRequired", "showCorrectAnswers",
] as const;
const dateFields = ["dueAt", "availableFrom", "availableUntil", "showCorrectAnswersAt"] as const;

export function readQuizChanges(body: unknown, current: QuizSettings): Partial<QuizSettings> | string {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Provide a quiz settings object.";
  }

  const input = body as Record<string, unknown>;
  const changes: Partial<QuizSettings> = {};
  for (const field of booleanFields) {
    if (!(field in input)) continue;
    const value = input[field];
    if (typeof value !== "boolean") return "Quiz toggles must be on or off.";
    changes[field] = value;
  }

  for (const field of dateFields) {
    if (!(field in input)) continue;
    const value = input[field];
    if (value === null) {
      changes[field] = null;
      continue;
    }
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
      return "Enter valid dates for quiz availability and answer display.";
    }
    changes[field] = new Date(value).toISOString();
  }

  if ("title" in input) {
    if (typeof input.title !== "string" || !input.title.trim()) return "Quiz title is required.";
    changes.title = input.title.trim();
  }
  if ("description" in input) {
    if (typeof input.description !== "string") return "Quiz description must be text.";
    changes.description = sanitizeHtml(input.description);
  }
  if ("quizType" in input) {
    const quizType = quizTypes.find((type) => type === input.quizType);
    if (!quizType) return "Select a valid quiz type.";
    changes.quizType = quizType;
  }
  if ("assignmentGroup" in input) {
    const assignmentGroup = assignmentGroups.find((group) => group === input.assignmentGroup);
    if (!assignmentGroup) return "Select a valid assignment group.";
    changes.assignmentGroup = assignmentGroup;
  }
  if ("accessCode" in input) {
    if (input.accessCode !== null && typeof input.accessCode !== "string") return "Enter a valid access code.";
    changes.accessCode = input.accessCode?.trim() || null;
    changes.accessCodeRequired = changes.accessCode !== null;
  }
  if ("timeLimitMinutes" in input) {
    const minutes = input.timeLimitMinutes;
    if (minutes !== null && (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 1)) {
      return "Time limit must be a positive whole number of minutes.";
    }
    changes.timeLimitMinutes = minutes;
  }
  if ("maxAttempts" in input) {
    const attempts = input.maxAttempts;
    if (typeof attempts !== "number" || !Number.isSafeInteger(attempts) || attempts < 1) {
      return "Allowed attempts must be a positive whole number.";
    }
    changes.maxAttempts = attempts;
  }

  const settings = { ...current, ...changes };
  if (settings.availableFrom && settings.availableUntil && settings.availableFrom > settings.availableUntil) {
    return "Available Until must be on or after Available From.";
  }
  return changes;
}

export function publicQuiz({ accessCode, ...quiz }: Quiz) {
  return quiz;
}

export function mayShowCorrectAnswers(quiz: Quiz, now = Date.now()) {
  return quiz.showCorrectAnswers &&
    (!quiz.showCorrectAnswersAt || now >= Date.parse(quiz.showCorrectAnswersAt));
}
