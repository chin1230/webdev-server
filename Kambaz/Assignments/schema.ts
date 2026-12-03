import mongoose from "mongoose";

const assignmentSchema = new mongoose.Schema(
  {
    _id: String,
    course: { type: String, immutable: true },
    title: String,
    description: String,
    points: Number,
    due: String,
    available: String,
    availableUntil: String,
    assignmentGroup: String,
    displayGradeAs: String,
    submissionType: String,
    entryOptions: [String],
    assignTo: String,
    notes: String,
  },
  { collection: "assignments" },
);

export default assignmentSchema;