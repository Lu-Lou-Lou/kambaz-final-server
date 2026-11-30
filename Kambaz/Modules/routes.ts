import type { Express } from "express";
import ModulesDao from "./dao";
import { readChanges, requireCourseAccess, requireCourseOwner, requireFaculty, type Database } from "../http";

const defaults = { name: "", description: "" };

export default function ModuleRoutes(app: Express, db: Database) {
  const dao = ModulesDao(db);
  app.get("/api/courses/:courseId/modules", (req, res) => {
    const course = requireCourseAccess(req, res, db, req.params.courseId);
    if (course) res.json(dao.findModulesForCourse(course._id));
  });
  app.post("/api/courses/:courseId/modules", (req, res) => {
    const course = requireCourseOwner(req, res, db, req.params.courseId);
    if (!course) return;
    const changes = readChanges(req.body, defaults);
    if (!changes?.name) {
      res.status(400).json({ message: "Provide a valid module name and description." });
      return;
    }
    res.json(dao.createModule(course._id, { ...defaults, ...changes }));
  });
  app.put("/api/modules/:moduleId", (req, res) => {
    if (!requireFaculty(req, res)) return;
    const item = dao.findModule(req.params.moduleId);
    if (!item) {
      res.status(404).json({ message: "Module not found." });
      return;
    }
    if (!requireCourseOwner(req, res, db, item.course)) return;
    const changes = readChanges(req.body, defaults);
    if (!changes) {
      res.status(400).json({ message: "Provide valid module fields." });
      return;
    }
    res.json(dao.updateModule(item, changes));
  });
  app.delete("/api/modules/:moduleId", (req, res) => {
    if (!requireFaculty(req, res)) return;
    const item = dao.findModule(req.params.moduleId);
    if (!item) {
      res.status(404).json({ message: "Module not found." });
      return;
    }
    if (!requireCourseOwner(req, res, db, item.course)) return;
    dao.deleteModule(item._id);
    res.sendStatus(200);
  });
}
