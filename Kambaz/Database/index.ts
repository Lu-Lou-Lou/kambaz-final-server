import courses from "./courses.json";
import modules from "./modules.json";
import assignments from "./assignments.json";
import users from "./users.json";
import enrollments from "./enrollments.json";
import {
  quizAnswerKeys,
  quizAttempts,
  quizQuestions,
  quizzes,
} from "../Quizzes/data";

const db = {
  courses,
  modules,
  assignments,
  users,
  enrollments,
  quizzes,
  quizQuestions,
  quizAnswerKeys,
  quizAttempts,
};

export default db;
