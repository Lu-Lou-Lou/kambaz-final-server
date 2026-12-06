import { v4 as uuid } from "uuid";
import type { Course, Database } from "../http";
import type { EnrollmentsRepository } from "../Enrollments/dao";
import model from "./model";

export type { Course } from "../http";
type CourseFields = Omit<Course, "_id" | "owner">;

export default function CoursesDao(db: Database, persistent: boolean, enrollments: EnrollmentsRepository) {
  const findAllCourses = async () => persistent ? model.find().lean() : db.courses;
  const findCourseById = async (id: string) =>
    persistent ? model.findById(id).lean() : db.courses.find((course) => course._id === id);
  const findCoursesForEnrolledUser = async (id: string) => {
    const ids = new Set((await enrollments.findEnrollmentsForUser(id)).map((entry) => entry.course));
    return persistent ? model.find({ _id: { $in: [...ids] } }).lean()
      : db.courses.filter((course) => ids.has(course._id));
  };
  const findCoursesForOwner = async (id: string) =>
    persistent ? model.find({ owner: id }).lean() : db.courses.filter((course) => course.owner === id);

  const createCourse = async (course: CourseFields, creator: string) => {
    const created = { ...course, _id: uuid(), owner: creator };
    if (persistent) {
      // The course only becomes visible after the creator's enrollment exists.
      try {
        await enrollments.enrollUserInCourse(creator, created._id);
        await model.create(created);
      } catch (error) {
        // A write may have succeeded before the connection failed.
        if (await model.exists({ _id: created._id, owner: creator })) return created;
        await enrollments.unenrollUserFromCourse(creator, created._id);
        throw error;
      }
    } else {
      await enrollments.enrollUserInCourse(creator, created._id);
      db.courses.push(created);
    }
    return created;
  };
  const updateCourse = async (course: Course, updates: Partial<CourseFields>) =>
    persistent ? model.findOneAndUpdate({ _id: course._id, owner: course.owner },
      { $set: updates }, { returnDocument: "after" }).lean() : Object.assign(course, updates);
  const deleteCourse = async (id: string) => {
    await enrollments.deleteCourseEnrollments(id);
    if (persistent) await model.deleteOne({ _id: id });
    else db.courses = db.courses.filter((course) => course._id !== id);
    db.modules = db.modules.filter((item) => item.course !== id);
    db.assignments = db.assignments.filter((item) => item.course !== id);
  };
  return { findAllCourses, findCourseById, findCoursesForEnrolledUser, findCoursesForOwner, createCourse, updateCourse, deleteCourse };
}

export type CoursesRepository = ReturnType<typeof CoursesDao>;
