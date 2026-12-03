import mongoose from "mongoose";

const todoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    completed: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  {
    collection: "todos",
    versionKey: false,
  },
);

export default mongoose.model("Lab6Todo", todoSchema);