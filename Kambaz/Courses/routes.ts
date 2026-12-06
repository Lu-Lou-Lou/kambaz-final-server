import type { Express } from "express";
import { readChanges, requireCourseAccess, requireCourseOwner, requireFaculty, requireUser, type CourseAuthorization } from "../http";

const defaults = {
  name: "", number: "", description: "", startDate: "", endDate: "",
  department: "", credits: 0, image: "/images/reactjs.jpg",
};

export default function CourseRoutes(app: Express, access: CourseAuthorization) {
  const dao = access.courses;
  app.get("/api/courses", async (_req, res) => res.json(await dao.findAllCourses()));
  app.get("/api/courses/:courseId", async (req, res) => {
    const course = await requireCourseAccess(req, res, access, req.params.courseId);
    if (course) res.json(course);
  });
  app.get("/api/users/:userId/courses", async (req, res) => {
    const { userId } = req.params;
    const user = requireUser(req, res);
    if (!user) return;
    if (userId !== "current" && userId !== user._id) {
      res.status(403).json({ message: "You can only view your own courses." });
      return;
    }
    res.json(user.role === "FACULTY"
      ? await dao.findCoursesForOwner(user._id)
      : await dao.findCoursesForEnrolledUser(user._id));
  });
  app.post("/api/users/current/courses", async (req, res) => {
    if (!requireFaculty(req, res)) return;
    const changes = readChanges(req.body, defaults, ["owner"]);
    if (!changes?.name) {
      res.status(400).json({ message: "Provide a valid course name and course fields." });
      return;
    }
    res.json(await dao.createCourse({ ...defaults, ...changes }, req.currentUser!._id));
  });
  app.put("/api/courses/:courseId", async (req, res) => {
    const course = await requireCourseOwner(req, res, access, req.params.courseId);
    if (!course) return;
    const changes = readChanges(req.body, defaults, ["owner"]);
    if (!changes) {
      res.status(400).json({ message: "Provide valid course fields." });
      return;
    }
    const updated = await dao.updateCourse(course, changes);
    if (updated) res.json(updated);
    else res.status(404).json({ message: "Course not found." });
  });
  app.delete("/api/courses/:courseId", async (req, res) => {
    const course = await requireCourseOwner(req, res, access, req.params.courseId);
    if (!course) return;
    await dao.deleteCourse(course._id);
    res.sendStatus(200);
  });
}
