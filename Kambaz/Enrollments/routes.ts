import type { Express, Request, Response } from "express";
import { requireUser, type CourseAuthorization } from "../http";

export default function EnrollmentRoutes(app: Express, access: CourseAuthorization) {
  const dao = access.enrollments;
  async function target(req: Request<{ uid: string; cid: string }>, res: Response) {
    const user = requireUser(req, res);
    if (!user) return;
    const { uid, cid } = req.params;
    if (uid !== "current" && uid !== user._id) {
      res.status(403).json({ message: "You can only change your own enrollments." });
      return;
    }
    if (!await access.courses.findCourseById(cid)) {
      res.status(404).json({ message: "Course not found." });
      return;
    }
    return { user: user._id, course: cid };
  }

  app.post("/api/users/:uid/courses/:cid", async (req, res) => {
    const entry = await target(req, res);
    if (entry) res.json(await dao.enrollUserInCourse(entry.user, entry.course));
  });
  app.delete("/api/users/:uid/courses/:cid", async (req, res) => {
    const entry = await target(req, res);
    if (entry) {
      await dao.unenrollUserFromCourse(entry.user, entry.course);
      res.sendStatus(200);
    }
  });
}
