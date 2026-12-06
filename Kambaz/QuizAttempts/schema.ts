import mongoose from "mongoose";
import type { QuizAttemptStatus } from "../Quizzes/types";

export type StoredQuizAttemptRecord = {
  _id: string;
  quizId: string;
  studentId: string;
  attemptNumber: number;
  status: QuizAttemptStatus;
  payload: string;
};

const schema = new mongoose.Schema<StoredQuizAttemptRecord>({
  _id: String,
  quizId: { type: String, required: true, index: true },
  studentId: { type: String, required: true, index: true },
  attemptNumber: { type: Number, required: true },
  status: {
    type: String,
    enum: ["IN_PROGRESS", "SUBMITTED", "EXPIRED"],
    required: true,
  },
  payload: { type: String, required: true },
}, { collection: "quizAttempts", versionKey: false });

schema.index({ quizId: 1, studentId: 1, attemptNumber: -1 });

export default schema;
