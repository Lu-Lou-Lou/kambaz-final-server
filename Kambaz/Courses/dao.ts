import { v4 as uuid } from "uuid";
import type { Course, Database } from "../http";
import EnrollmentsDao from "../Enrollments/dao";

export type { Course } from "../http";

type CourseFields = Omit<Course, "_id" | "owner">;

export default function CoursesDao(db: Database) {
  const enrollments = EnrollmentsDao(db);
  const findAllCourses = () => db.courses;
  const findCourseById = (id: string) => db.courses.find((course) => course._id === id);
  const findCoursesForEnrolledUser = (id: string) => {
    const ids = new Set(enrollments.findEnrollmentsForUser(id).map((entry) => entry.course));
    return db.courses.filter((course) => ids.has(course._id));
  };
  const findCoursesForOwner = (id: string) => db.courses.filter((course) => course.owner === id);
  const createCourse = (course: CourseFields, creator: string) => {
    const created = { ...course, _id: uuid(), owner: creator };
    db.courses.push(created);
    enrollments.enrollUserInCourse(creator, created._id);
    return created;
  };
  const updateCourse = (course: Course, updates: Partial<CourseFields>) =>
    Object.assign(course, updates);
  const deleteCourse = (id: string) => {
    db.courses = db.courses.filter((course) => course._id !== id);
    db.enrollments = db.enrollments.filter((entry) => entry.course !== id);
    db.modules = db.modules.filter((item) => item.course !== id);
    db.assignments = db.assignments.filter((item) => item.course !== id);
  };
  return { findAllCourses, findCourseById, findCoursesForEnrolledUser, findCoursesForOwner, createCourse, updateCourse, deleteCourse };
}
