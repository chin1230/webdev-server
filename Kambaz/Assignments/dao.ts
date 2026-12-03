import model from "./model";
import { v4 as uuidv4 } from "uuid";
import type { InferSchemaType } from "mongoose";
import type schema from "./schema";

type Assignment = InferSchemaType<typeof schema>;

export default function AssignmentsDao() {
  function findAssignmentsForCourse(courseId: string) {
    return model.find({ course: courseId });
  }

  function createAssignment(assignment: Partial<Assignment>) {
    const newAssignment = { ...assignment, _id: uuidv4() };
    return model.create(newAssignment);
  }

  function updateAssignment(id: string, input: Partial<Assignment>) {
    const changes = { ...input };
    delete changes._id;
    delete changes.course;
    return model.findByIdAndUpdate(
      id,
      { $set: changes },
      { returnDocument: "after" },
    );
  }

  function deleteAssignment(id: string) {
    return model.deleteOne({ _id: id });
  }

  return {
    findAssignmentsForCourse,
    createAssignment,
    updateAssignment,
    deleteAssignment,
  };
}