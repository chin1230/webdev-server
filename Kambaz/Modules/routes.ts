import type { Express, Request, Response } from "express";
import ModulesDao from "./dao";

export default function ModuleRoutes(app: Express) {
  const dao = ModulesDao();

  const findModulesForCourse = async (
    req: Request<{ courseId: string }>,
    res: Response,
  ) => {
    const { courseId } = req.params;
    const modules = await dao.findModulesForCourse(courseId);
    res.json(modules);
  };

  const createModuleForCourse = async (
    req: Request<{ courseId: string }>,
    res: Response,
  ) => {
    const { courseId } = req.params;
    const created = await dao.createModule({ ...req.body, course: courseId });
    res.json(created);
  };

  const deleteModule = async (
    req: Request<{ moduleId: string }>,
    res: Response,
  ) => {
    const status = await dao.deleteModule(req.params.moduleId);
    res.send(status);
  };

  const updateModule = async (
    req: Request<{ moduleId: string }>,
    res: Response,
  ) => {
    const status = await dao.updateModule(req.params.moduleId, req.body);
    res.send(status);
  };

  app.get("/api/courses/:courseId/modules", findModulesForCourse);
  app.post("/api/courses/:courseId/modules", createModuleForCourse);
  app.delete("/api/modules/:moduleId", deleteModule);
  app.put("/api/modules/:moduleId", updateModule);
}