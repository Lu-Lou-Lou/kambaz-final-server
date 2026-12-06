import express from "express";
import cors from "cors";
import session from "express-session";
import "dotenv/config";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import db from "./Kambaz/Database";
import UsersDao from "./Kambaz/Users/dao";
import CoursesDao from "./Kambaz/Courses/dao";
import EnrollmentsDao from "./Kambaz/Enrollments/dao";
import { initializeFixtures, initializeQuizFixtures } from "./Kambaz/Database/initialize";
import MongoSessionStore from "./Kambaz/Database/sessionStore";
import UserRoutes from "./Kambaz/Users/routes";
import CourseRoutes from "./Kambaz/Courses/routes";
import ModuleRoutes from "./Kambaz/Modules/routes";
import AssignmentRoutes from "./Kambaz/Assignments/routes";
import EnrollmentRoutes from "./Kambaz/Enrollments/routes";
import QuizAttemptRoutes from "./Kambaz/QuizAttempts/routes";
import QuestionsDao from "./Kambaz/Questions/dao";
import QuestionRoutes from "./Kambaz/Questions/routes";
import QuizRoutes from "./Kambaz/Quizzes/routes";
import QuizzesDao from "./Kambaz/Quizzes/dao";
import QuizAttemptsDao from "./Kambaz/QuizAttempts/dao";

const app = express();
const production = (process.env.SERVER_ENV ?? process.env.NODE_ENV) === "production";
const clientOrigin = process.env.CLIENT_URL || "http://localhost:3000";
if (production && (!process.env.SESSION_SECRET?.trim() || !process.env.CLIENT_URL?.trim())) {
  throw new Error("Set both SESSION_SECRET and CLIENT_URL for production.");
}
if (production) app.set("trust proxy", 1);

app.use(cors({
  credentials: true,
  origin: clientOrigin,
}));
app.use("/api", (req, res, next) => {
  const origin = req.get("Origin");
  if (origin && origin !== clientOrigin && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.status(403).json({ message: "Request origin is not allowed." });
    return;
  }
  next();
});
async function start() {
  const connection = process.env.DATABASE_CONNECTION_STRING?.trim();
  const secret = process.env.SESSION_SECRET;
  if (connection && !secret?.trim()) {
    throw new Error("Set a stable SESSION_SECRET when MongoDB is enabled.");
  }
  if (production && !connection) {
    throw new Error("Set DATABASE_CONNECTION_STRING for production.");
  }
  const persistent = Boolean(connection);
  if (connection) {
    try {
      await mongoose.connect(connection);
      await MongoSessionStore.initialize();
    } catch {
      throw new Error("Unable to connect to MongoDB or initialize the session store.");
    }
    await initializeFixtures(db);
    await initializeQuizFixtures(db);
  }

  const users = UsersDao(db, persistent, production);
  const enrollments = EnrollmentsDao(db, persistent);
  const courses = CoursesDao(db, persistent, enrollments);
  const access = { courses, enrollments };
  const questions = QuestionsDao(db, persistent);
  const quizzes = QuizzesDao(db, persistent);
  const attempts = QuizAttemptsDao(db, persistent);
  await attempts.initialize();

  app.use(session({
    secret: secret || randomBytes(32).toString("hex"),
    store: persistent ? new MongoSessionStore() : undefined,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: production ? "none" : "lax", secure: production },
  }));
  app.use(express.json());
  app.use("/api", async (req, _res, next) => {
    if (req.session.userId) req.currentUser = await users.findUserById(req.session.userId);
    next();
  });

  app.get("/", (_req, res) => res.send("Kambaz Quizzes API"));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  UserRoutes(app, users);
  CourseRoutes(app, access);
  ModuleRoutes(app, db, access);
  AssignmentRoutes(app, db, access);
  EnrollmentRoutes(app, access);
  QuizRoutes(app, access, quizzes, attempts, questions);
  QuizAttemptRoutes(app, access, quizzes, attempts, questions);
  QuestionRoutes(app, access, quizzes, questions);
  app.use(((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error?.type === "entity.parse.failed") {
      res.status(400).json({ message: "Invalid JSON." });
      return;
    }
    res.status(500).json({ message: "Unable to complete the request." });
  }) satisfies express.ErrorRequestHandler);

  const port = process.env.PORT || 4000;
  await new Promise<void>((resolve, reject) => {
    app.listen(port, (error?: Error) => {
      if (error) reject(error);
      else resolve();
    });
  });
  console.log(`Server listening on port ${port}`);
}

start().catch(async (error: unknown) => {
  console.error("Unable to start the Kambaz server:", error instanceof Error && error.name === "Error" ? error.message : "Database initialization failed.");
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
