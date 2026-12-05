import mongoose from "mongoose";
import type { Enrollment } from "./dao";

const schema = new mongoose.Schema<Enrollment>({
  _id: String,
  user: { type: String, required: true },
  course: { type: String, required: true, index: true },
}, { collection: "enrollments", versionKey: false, autoIndex: false, autoCreate: false });
schema.index({ user: 1, course: 1 }, { unique: true });

export default mongoose.model("Enrollment", schema);
