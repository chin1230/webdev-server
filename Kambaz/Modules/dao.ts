import model from "./model";
import { v4 as uuidv4 } from "uuid";
import type { InferSchemaType } from "mongoose";
import type schema from "./schema";

type CourseModule = InferSchemaType<typeof schema>;

export default function ModulesDao() {
  function findModulesForCourse(courseId: string) {
    return model.find({ course: courseId });
  }

  function createModule(module: Partial<CourseModule>) {
    const newModule = { ...module, _id: uuidv4() };
    return model.create(newModule);
  }

  function deleteModule(moduleId: string) {
    return model.deleteOne({ _id: moduleId });
  }

  function updateModule(moduleId: string, moduleUpdates: Partial<CourseModule>) {
    return model.updateOne({ _id: moduleId }, { $set: moduleUpdates });
  }

  return { findModulesForCourse, createModule, deleteModule, updateModule };
}