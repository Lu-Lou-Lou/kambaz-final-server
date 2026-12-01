import courses from "./courses.json";
import modules from "./modules.json";
import assignments from "./assignments.json";
import users from "./users.json";
import enrollments from "./enrollments.json";
import type { Question } from "../Questions/grading";

const questions: Question[] = [];
const db = { courses, modules, assignments, users, enrollments, questions };

export default db;
