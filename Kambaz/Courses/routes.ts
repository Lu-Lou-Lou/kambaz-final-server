import type { Express } from "express";
import CoursesDao from "./dao";
import { readChanges, requireCourseAccess, requireCourseOwner, requireFaculty, requireUser, type Database } from "../http";

const defaults = {
  name: "", number: "", description: "", startDate: "", endDate: "",
  department: "", credits: 0, image: "/images/reactjs.jpg",
};

export default function CourseRoutes(app: Express, db: Database) {
  const dao = CoursesDao(db);
  app.get("/api/courses", (_req, res) => res.json(dao.findAllCourses()));
  app.get("/api/courses/:courseId", (req, res) => {
    const course = requireCourseAccess(req, res, db, req.params.courseId);
    if (course) res.json(course);
  });
  app.get("/api/users/:userId/courses", (req, res) => {
    const { userId } = req.params;
    const user = requireUser(req, res);
    if (!user) return;
    if (userId !== "current" && userId !== user._id) {
      res.status(403).json({ message: "You can only view your own courses." });
      return;
    }
    res.json(user.role === "FACULTY"
      ? dao.findCoursesForOwner(user._id)
      : dao.findCoursesForEnrolledUser(user._id));
  });
  app.post("/api/users/current/courses", (req, res) => {
    if (!requireFaculty(req, res)) return;
    const changes = readChanges(req.body, defaults, ["owner"]);
    if (!changes?.name) {
      res.status(400).json({ message: "Provide a valid course name and course fields." });
      return;
    }
    res.json(dao.createCourse({ ...defaults, ...changes }, req.session.currentUser!._id));
  });
  app.put("/api/courses/:courseId", (req, res) => {
    const course = requireCourseOwner(req, res, db, req.params.courseId);
    if (!course) return;
    const changes = readChanges(req.body, defaults, ["owner"]);
    if (!changes) {
      res.status(400).json({ message: "Provide valid course fields." });
      return;
    }
    res.json(dao.updateCourse(course, changes));
  });
  app.delete("/api/courses/:courseId", (req, res) => {
    const course = requireCourseOwner(req, res, db, req.params.courseId);
    if (!course) return;
    dao.deleteCourse(course._id);
    res.sendStatus(200);
  });
}
