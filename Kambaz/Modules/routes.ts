import { saveDatabase } from "../Database/persistence";
import type { Express, Request, Response } from "express";
import type Database from "../Database";
import ModulesDao from "./dao";

export default function ModuleRoutes(app: Express, db: typeof Database) {
  const dao = ModulesDao(db);

  function canEdit(req: Request, course: string) {
    const user = req.session.currentUser;
    return (
      user?.role === "FACULTY" &&
      db.enrollments.some((e) => e.user === user._id && e.course === course)
    );
  }

  const findModulesForCourse = (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;

    const user = req.session.currentUser;
    if (!user) {
      res.sendStatus(401);
      return;
    }
    if (!db.enrollments.some((row) => row.user === user._id && row.course === courseId)) {
      res.sendStatus(403);
      return;
    }
    res.json(dao.findModulesForCourse(courseId));
  };

  const createModuleForCourse = (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;

    if (!canEdit(req, courseId)) {
      res.sendStatus(403);
      return;
    }
    const module = {
      description: "",
      lessons: [],
      ...req.body,
      course: courseId,
    };

    const newModule = dao.createModule(module);

    saveDatabase();
    res.json(newModule);
  };

  const deleteModule = (req: Request<{ moduleId: string }>, res: Response) => {
    const { moduleId } = req.params;

    const module = db.modules.find((m) => m._id === moduleId);
    if (!module) {
      res.sendStatus(404);
      return;
    }
    if (!canEdit(req, module.course)) {
      res.sendStatus(403);
      return;
    }
    dao.deleteModule(moduleId);

    saveDatabase();
    res.sendStatus(200);
  };

  const updateModule = (req: Request<{ moduleId: string }>, res: Response) => {
    const { moduleId } = req.params;
    const module = db.modules.find((m) => m._id === moduleId);
    if (!module) {
      res.sendStatus(404);
      return;
    }
    if (!canEdit(req, module.course)) {
      res.sendStatus(403);
      return;
    }
    const saved = dao.updateModule(moduleId, req.body);

    if (!saved) {
      res.status(404).json({
        message: "Module not found",
      });
      return;
    }

    saveDatabase();
    res.json(saved);
  };

  app.get("/api/courses/:courseId/modules", findModulesForCourse);

  app.post("/api/courses/:courseId/modules", createModuleForCourse);

  app.delete("/api/modules/:moduleId", deleteModule);
  app.put("/api/modules/:moduleId", updateModule);
}
