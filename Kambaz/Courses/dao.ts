import { v4 as uuidv4 } from "uuid";
import type db from "../Database";
import model from "./model";

type Course = (typeof db.courses)[number];

export default function CoursesDao() {
  function findAllCourses() {
    return model.find();
  }

  function findCourseById(courseId: string) {
    return model.findById(courseId);
  }

  function createCourse(course: Partial<Omit<Course, "_id">> & {
    createdBy?: string;
    publicLabCourse: boolean;
  }) {
    const newCourse = { ...course, _id: uuidv4() };
    return model.create(newCourse);
  }

  function deleteCourse(courseId: string) {
    return model.deleteOne({ _id: courseId });
  }

  function updateCourse(
    courseId: string,
    courseUpdates: Partial<Course>,
  ) {
    return model.updateOne({ _id: courseId }, { $set: courseUpdates });
  }

  return {
    findAllCourses,
    findCourseById,
    createCourse,
    deleteCourse,
    updateCourse,
  };
}