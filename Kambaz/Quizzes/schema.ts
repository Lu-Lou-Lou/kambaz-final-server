import mongoose from "mongoose";
import { assignmentGroups, defaultQuizSettings, quizTypes } from "./settings";
import type { Quiz } from "./types";

const schema = new mongoose.Schema<Quiz & { demoFixture?: boolean }>({
  _id: String,
  demoFixture: { type: Boolean, select: false },
  courseId: { type: String, required: true, index: true },
  title: { type: String, required: true, default: defaultQuizSettings.title },
  description: { type: String, default: defaultQuizSettings.description },
  quizType: { type: String, enum: quizTypes, default: defaultQuizSettings.quizType },
  assignmentGroup: { type: String, enum: assignmentGroups, default: defaultQuizSettings.assignmentGroup },
  published: { type: Boolean, default: defaultQuizSettings.published },
  availableFrom: { type: String, default: null },
  availableUntil: { type: String, default: null },
  dueAt: { type: String, default: null },
  timeLimitMinutes: { type: Number, default: defaultQuizSettings.timeLimitMinutes },
  multipleAttempts: { type: Boolean, default: defaultQuizSettings.multipleAttempts },
  maxAttempts: { type: Number, default: defaultQuizSettings.maxAttempts },
  shuffleAnswers: { type: Boolean, default: defaultQuizSettings.shuffleAnswers },
  oneQuestionAtATime: { type: Boolean, default: defaultQuizSettings.oneQuestionAtATime },
  lockQuestionsAfterAnswering: { type: Boolean, default: defaultQuizSettings.lockQuestionsAfterAnswering },
  webcamRequired: { type: Boolean, default: defaultQuizSettings.webcamRequired },
  accessCodeRequired: { type: Boolean, default: defaultQuizSettings.accessCodeRequired },
  accessCode: { type: String, default: null },
  showCorrectAnswers: { type: Boolean, default: defaultQuizSettings.showCorrectAnswers },
  showCorrectAnswersAt: { type: String, default: null },
}, { collection: "quizzes", versionKey: false });

export default schema;
