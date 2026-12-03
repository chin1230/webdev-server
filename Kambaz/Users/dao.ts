import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { v4 as uuidv4 } from "uuid";
import UserModel from "./model";

export const publicA6Lab = process.env.A6_PUBLIC_LAB === "true";

function userFilter(userId: string, practiceOnly: boolean) {
  return practiceOnly
    ? { _id: userId, publicLabStudent: true, role: "STUDENT" as const }
    : { _id: userId };
}

export const isPublicLabStudent = (userId: string) =>
  UserModel.exists(userFilter(userId, true));

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function matchesPassword(password: string, stored: string) {
  if (!stored) return false;

  // 兼容从课程 users.json 导入的账号。
  if (!stored.startsWith("scrypt:")) return stored === password;

  const [, salt, hash] = stored.split(":");
  if (!salt || !hash || !/^[0-9a-f]{128}$/i.test(hash)) return false;

  return timingSafeEqual(
    Buffer.from(hash, "hex"),
    scryptSync(password, salt, 64),
  );
}

function toProfile(user: InstanceType<typeof UserModel> | null) {
  if (!user) return null;

  return {
    _id: String(user._id),
    username: user.username,
    password: "",
    role: user.role ?? "USER",
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    email: user.email ?? "",
    dob: user.dob?.toISOString().slice(0, 10) ?? "",
    loginId: user.loginId ?? "",
    section: user.section ?? "",
    lastActivity: user.lastActivity?.toISOString() ?? "",
    totalActivity: user.totalActivity ?? "",
  };
}

type Profile = NonNullable<ReturnType<typeof toProfile>>;

type NewUser = Partial<Profile> & {
  username: string;
  password: string;
};

export default function UsersDao() {
  const findAllUsers = async () => {
    const users = await UserModel.find();
    return users.map(toProfile);
  };

  const findUsersByRole = async (role: string) => {
    const users = await UserModel.find().where("role").equals(role);
    return users.map(toProfile);
  };

  const findUsersByPartialName = async (name: string) => {
    const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(literal, "i");

    const users = await UserModel.find({
      $or: [{ firstName: pattern }, { lastName: pattern }],
    });

    return users.map(toProfile);
  };

  const findUserById = async (id: string) =>
    toProfile(await UserModel.findById(id));

  const findUserByUsername = async (username: string) =>
    toProfile(await UserModel.findOne({ username }));

  const findUserByCredentials = async (username: string, password: string) => {
    const user = await UserModel.findOne({ username }).select("+password");

    if (!user || !matchesPassword(password, user.password)) return null;
    return toProfile(user);
  };

  const createUser = async (input: NewUser, practice = false) => {
    const user = await UserModel.create({
      ...input,
      _id: uuidv4(),
      publicLabStudent: publicA6Lab && practice && input.role === "STUDENT",
      password: hashPassword(input.password),
    });

    return toProfile(user);
  };

  const updateUser = (
    userId: string,
    input: Omit<Partial<Profile>, "_id">,
    practiceOnly = false,
  ) => {
    const { password, ...fields } = input;
    const user = password
      ? { ...fields, password: hashPassword(password) }
      : fields;

    return UserModel.updateOne(
      userFilter(userId, practiceOnly),
      { $set: user },
      { runValidators: true },
    );
  };

  const deleteUser = async (userId: string, practiceOnly = false) =>
    toProfile(await UserModel.findOneAndDelete(userFilter(userId, practiceOnly)));

  return {
    findAllUsers,
    findUsersByRole,
    findUsersByPartialName,
    findUserById,
    findUserByUsername,
    findUserByCredentials,
    createUser,
    updateUser,
    deleteUser,
  };
}