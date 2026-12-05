import mongoose from "mongoose";
import type { User } from "./dao";

const schema = new mongoose.Schema<User>({
  _id: String,
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  firstName: String,
  lastName: String,
  email: String,
  role: { type: String, enum: ["STUDENT", "FACULTY", "TA", "ADMIN"], required: true },
  loginId: String,
  section: String,
  lastActivity: String,
  totalActivity: String,
  dob: String,
}, { collection: "users", versionKey: false, autoIndex: false, autoCreate: false });

export default mongoose.model("User", schema);
