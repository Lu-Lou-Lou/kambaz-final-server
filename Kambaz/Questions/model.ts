import mongoose from "mongoose";
import type { QuizAnswerKey, QuizChoice, QuizQuestion } from "../Quizzes/types";

export type StoredQuestion = Omit<QuizQuestion, "type"> & {
  type: QuizQuestion["type"];
  choices?: QuizChoice[];
  answerKey: QuizAnswerKey;
  order: number;
};

const choice = new mongoose.Schema<QuizChoice>({
  _id: String,
  text: String,
}, { id: false });

const answerKey = new mongoose.Schema({
  questionId: { type: String, required: true },
  selectedChoiceId: String,
  booleanAnswer: Boolean,
  acceptedAnswers: { type: [String], default: undefined },
  ignoreCase: Boolean,
}, { _id: false });

const schema = new mongoose.Schema<StoredQuestion>({
  _id: String,
  quizId: { type: String, required: true },
  type: { type: String, enum: ["MULTIPLE_CHOICE", "TRUE_FALSE", "FILL_IN_BLANK"], required: true },
  title: String,
  prompt: String,
  points: { type: Number, required: true },
  choices: { type: [choice], default: undefined },
  answerKey: { type: answerKey, required: true, select: false },
  order: { type: Number, required: true },
}, { collection: "questions", versionKey: false, autoIndex: false, autoCreate: false });

schema.index({ quizId: 1, order: 1, _id: 1 });

export default mongoose.model("QuizQuestion", schema);
