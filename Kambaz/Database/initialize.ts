import mongoose from "mongoose";
import type { Database } from "../http";
import users from "../Users/model";
import courses from "../Courses/model";
import enrollments from "../Enrollments/model";
import quizzes from "../Quizzes/model";
import questions from "../Questions/model";
import { hashPassword } from "../Users/passwords";

const fixtureState = mongoose.model("KambazFixtureState", new mongoose.Schema({
  _id: String,
}, { collection: "kambazFixtureState", versionKey: false, autoIndex: false, autoCreate: false }));
const batchOneFixtures = "users-courses-enrollments-v1";

export const fixtureAdminUsername = "kambaz-admin";

export function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export function userFixtures(db: Database) {
  return db.users.map((user) =>
    user._id === "999" ? { ...user, username: fixtureAdminUsername } : { ...user });
}

export async function initializeFixtures(db: Database) {
  // Index creation checks existing data and index definitions before any seed writes.
  for (const model of [users, courses, enrollments]) {
    try {
      await model.createIndexes();
    } catch {
      throw new Error(`Unable to prepare ${model.collection.name} indexes. Check for duplicate data or conflicting indexes.`);
    }
  }

  if (await fixtureState.exists({ _id: batchOneFixtures })) return;
  const fixtures = userFixtures(db);

  for (const user of fixtures) {
    if (await users.exists({ _id: user._id })) continue;
    if (await users.exists({ username: user.username })) {
      throw new Error(`Fixture user ID ${user._id} conflicts with an existing username.`);
    }
  }
  for (const entry of db.enrollments) {
    if (await enrollments.exists({ _id: entry._id })) continue;
    if (await enrollments.exists({ user: entry.user, course: entry.course })) {
      throw new Error(`Fixture enrollment ID ${entry._id} conflicts with an existing user/course pair.`);
    }
  }

  for (const user of fixtures) {
    if (await users.exists({ _id: user._id })) continue;
    const password = await hashPassword(user.password);
    await users.updateOne({ _id: user._id }, { $setOnInsert: { ...user, password } }, { upsert: true });
  }
  for (const course of db.courses) {
    await courses.updateOne({ _id: course._id }, { $setOnInsert: course }, { upsert: true });
  }
  for (const entry of db.enrollments) {
    await enrollments.updateOne({ _id: entry._id }, { $setOnInsert: entry }, { upsert: true });
  }
  await fixtureState.updateOne({ _id: batchOneFixtures }, {
    $setOnInsert: { _id: batchOneFixtures },
  }, { upsert: true });
}

export async function initializeQuizFixtures(db: Database) {
  try {
    await questions.createIndexes();
  } catch {
    throw new Error("Unable to prepare question indexes. Check for conflicting indexes.");
  }
  const marker = "demo-quiz-questions-v1";
  if (await fixtureState.exists({ _id: marker })) return;

  const fixture = db.quizzes.find((quiz) => quiz._id === "QZ101");
  if (!fixture) throw new Error("Missing QZ101 demo quiz fixture.");
  const fixtureQuestions = db.quizQuestions.filter((question) => question.quizId === fixture._id);
  const stored = await quizzes.findById(fixture._id).select("+demoFixture").lean();
  const reserved = stored?.demoFixture === true && stored.courseId === fixture.courseId;
  const conflictingQuestions = await questions.exists({
    $or: [{ quizId: fixture._id }, { _id: { $in: fixtureQuestions.map((question) => question._id) } }],
  });

  // An existing unmarked quiz or question may belong to a different installation.
  if (reserved || (!stored && !conflictingQuestions && await courses.exists({ _id: fixture.courseId }))) {
    const parent = reserved ? stored : await quizzes.findOneAndUpdate({ _id: fixture._id }, {
      $setOnInsert: { ...fixture, demoFixture: true },
    }, { upsert: true, returnDocument: "after" }).select("+demoFixture").lean();

    if (parent?.demoFixture === true && parent.courseId === fixture.courseId) {
      for (const [order, question] of fixtureQuestions.entries()) {
        const answerKey = db.quizAnswerKeys.find((key) => key.questionId === question._id);
        if (!answerKey) throw new Error("Missing demo quiz answer-key fixture.");
        await questions.updateOne({ _id: question._id, quizId: fixture._id }, {
          $setOnInsert: { ...question, answerKey, order },
        }, { upsert: true });
      }
    }
  }

  await fixtureState.updateOne({ _id: marker }, {
    $setOnInsert: { _id: marker },
  }, { upsert: true });
}
