import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    _id: String,
    name: String,
    description: { type: String, default: "" },
    course: { type: String, immutable: true },
    lessons: [{ _id: String, name: String, description: String, module: String }],
  },
  { collection: "modules" },
);

export default schema;