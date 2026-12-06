import sanitizeHtml from "sanitize-html";
import type { QuestionDraft, QuestionOption } from "./types";

export const sanitizeQuestionPrompt = (prompt: string) => sanitizeHtml(prompt, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
  }).trim();

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readOptions(value: unknown): QuestionOption[] | null {
  if (!Array.isArray(value) || value.length < 2) return null;

  const options: QuestionOption[] = [];
  const ids = new Set<string>();
  for (const item of value) {
    const option = asRecord(item);
    if (!option) return null;
    const { id, text } = option;
    if (typeof id !== "string" || !id.trim() || ids.has(id)) return null;
    if (typeof text !== "string" || !text.trim()) return null;
    ids.add(id);
    options.push({ id, text: text.trim() });
  }
  return options;
}

export function readQuestion(value: unknown): QuestionDraft | string {
  const body = asRecord(value);
  if (!body) return "Provide a question object.";

  const { title, prompt, points, type } = body;
  if (typeof title !== "string" || !title.trim()) return "Question title is required.";
  if (typeof prompt !== "string") return "Question prompt is required.";
  if (typeof points !== "number" || !Number.isFinite(points) || points < 0) {
    return "Question points must be a non-negative number.";
  }

  const cleanPrompt = sanitizeQuestionPrompt(prompt);
  if (!cleanPrompt) return "Question prompt is required.";

  const fields = { title: title.trim(), prompt: cleanPrompt, points };
  switch (type) {
    case "multiple-choice": {
      const options = readOptions(body.options);
      if (!options) return "Provide at least two non-empty options with unique IDs.";
      const { correctOptionId } = body;
      if (typeof correctOptionId !== "string" || !options.some(({ id }) => id === correctOptionId)) {
        return "Select one of the available options as the correct answer.";
      }
      return { ...fields, type, options, correctOptionId };
    }

    case "true-false": {
      const { correctAnswer } = body;
      if (typeof correctAnswer !== "boolean") return "The correct answer must be true or false.";
      return { ...fields, type, correctAnswer };
    }

    case "fill-in-the-blank": {
      const { acceptedAnswers, ignoreCase } = body;
      if (!Array.isArray(acceptedAnswers) || !acceptedAnswers.length ||
          !acceptedAnswers.every((answer): answer is string =>
            typeof answer === "string" && Boolean(answer.trim()))) {
        return "Provide at least one accepted answer and remove any empty answers.";
      }
      if (typeof ignoreCase !== "boolean") return "Specify whether to ignore letter case.";
      return { ...fields, type, acceptedAnswers: acceptedAnswers.map((answer) => answer.trim()), ignoreCase };
    }

    default:
      return "Select a supported question type.";
  }
}
