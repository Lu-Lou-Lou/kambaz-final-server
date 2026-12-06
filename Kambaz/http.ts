import type { Request, Response } from "express";
import type { CoursesRepository } from "./Courses/dao";
import type { EnrollmentsRepository } from "./Enrollments/dao";
import type db from "./Database";

export type Database = typeof db;
export type CourseAuthorization = { courses: CoursesRepository; enrollments: EnrollmentsRepository };
export type Course = Database["courses"][number];

export function requireUser(req: Request, res: Response) {
  const user = req.currentUser;
  if (!user) res.status(401).json({ message: "Sign in to continue." });
  return user;
}

export function requireFaculty(req: Request, res: Response) {
  const user = requireUser(req, res);
  if (!user) return false;
  if (user.role === "FACULTY" || user.role === "ADMIN") return true;
  res.status(403).json({ message: "Faculty access is required." });
  return false;
}

export async function requireCourseOwner(
  req: Request, res: Response, access: CourseAuthorization, courseId: string,
): Promise<Course | undefined> {
  const user = requireUser(req, res);
  if (!user) return;
  const course = await findCourse(access, courseId, res);
  if (!course || !requireFaculty(req, res)) return;
  if (user.role === "ADMIN" || course.owner === user._id) return course;
  res.status(403).json({ message: "Course owner access is required." });
}

export async function requireCourseAccess(
  req: Request, res: Response, access: CourseAuthorization, courseId: string,
): Promise<Course | undefined> {
  const user = requireUser(req, res);
  if (!user) return;
  const course = await findCourse(access, courseId, res);
  if (!course) return;
  if (user.role === "ADMIN" || (user.role === "FACULTY" && course.owner === user._id)) return course;
  if (user.role === "STUDENT" && await access.enrollments.findEnrollment(user._id, course._id)) return course;
  res.status(403).json({ message: "Course access is required." });
}

async function findCourse(access: CourseAuthorization, courseId: string, res: Response): Promise<Course | undefined> {
  const course = await access.courses.findCourseById(courseId);
  if (!course) res.status(404).json({ message: "Course not found." });
  return course ?? undefined;
}

export function readChanges<T extends Record<string, string | number | boolean>>(
  body: unknown,
  defaults: T,
  readOnlyFields: readonly string[] = [],
): Partial<T> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === "_id" || key === "course" || readOnlyFields.includes(key)) continue;
    if (!Object.hasOwn(defaults, key) || typeof value !== typeof defaults[key]) return null;
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) return null;
    if (key === "name" && typeof value === "string" && !value.trim()) return null;
    changes[key] = value;
  }
  return Object.keys(changes).length ? changes as Partial<T> : null;
}
