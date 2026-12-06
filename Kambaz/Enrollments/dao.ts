import { v4 as uuid } from "uuid";
import type { Database } from "../http";
import { isDuplicateKey } from "../Database/initialize";
import model from "./model";

export type Enrollment = Database["enrollments"][number];

export default function EnrollmentsDao(db: Database, persistent: boolean) {
  const findEnrollmentsForUser = async (user: string) =>
    persistent ? model.find({ user }).lean() : db.enrollments.filter((entry) => entry.user === user);
  const findEnrollment = async (user: string, course: string) =>
    persistent ? model.findOne({ user, course }).lean()
      : db.enrollments.find((entry) => entry.user === user && entry.course === course);
  const enrollUserInCourse = async (user: string, course: string) => {
    if (persistent) {
      try {
        return await model.findOneAndUpdate({ user, course }, {
          $setOnInsert: { _id: uuid(), user, course },
        }, { upsert: true, returnDocument: "after" }).lean().orFail();
      } catch (error) {
        if (isDuplicateKey(error)) {
          const existing = await findEnrollment(user, course);
          if (existing) return existing;
        }
        throw error;
      }
    }
    const existing = db.enrollments.find((entry) => entry.user === user && entry.course === course);
    if (existing) return existing;
    const entry = { _id: uuid(), user, course };
    db.enrollments.push(entry);
    return entry;
  };
  const unenrollUserFromCourse = async (user: string, course: string) => {
    if (persistent) await model.deleteOne({ user, course });
    else db.enrollments = db.enrollments.filter((entry) => entry.user !== user || entry.course !== course);
  };
  const deleteCourseEnrollments = async (course: string) => {
    if (persistent) await model.deleteMany({ course });
    else db.enrollments = db.enrollments.filter((entry) => entry.course !== course);
  };
  return { findEnrollmentsForUser, findEnrollment, enrollUserInCourse, unenrollUserFromCourse, deleteCourseEnrollments };
}

export type EnrollmentsRepository = ReturnType<typeof EnrollmentsDao>;
