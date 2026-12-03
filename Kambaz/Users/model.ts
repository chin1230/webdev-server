import mongoose from "mongoose";
import userSchema from "./schema";

const UserModel = mongoose.model("UserModel", userSchema);

export default UserModel;