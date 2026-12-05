import mongoose from "mongoose";

const courseSchema = new mongoose.Schema(
  {
    _id: String,
    createdBy: { type: String, ref: "UserModel", immutable: true, index: true },
    publicLabCourse: { type: Boolean, immutable: true, default: false },
    name: String,
    number: String,
    credits: Number,
    description: String,
    image: String,
    startDate: Date,
    endDate: Date,
    department: String,
  },
  { collection: "courses" },
);

export default courseSchema;