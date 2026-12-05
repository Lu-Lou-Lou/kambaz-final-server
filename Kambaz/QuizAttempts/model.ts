import mongoose from "mongoose";
import schema, { type StoredQuizAttemptRecord } from "./schema";

export default mongoose.model<StoredQuizAttemptRecord>("QuizAttempt", schema);
