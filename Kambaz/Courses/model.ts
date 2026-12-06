import mongoose from "mongoose";
import type { Course } from "../http";

const schema = new mongoose.Schema<Course>({
  _id: String,
  owner: { type: String, required: true, index: true },
  name: String,
  number: String,
  description: String,
  startDate: String,
  endDate: String,
  department: String,
  credits: Number,
  image: String,
}, { collection: "courses", versionKey: false, autoIndex: false, autoCreate: false });

export default mongoose.model("Course", schema);
