import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { v4 as uuidv4 } from "uuid";
import UserModel from "./model";

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function matchesPassword(password: string, stored: string) {
  if (!stored) return false;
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
type NewUser = Partial<Profile> & { username: string; password: string };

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

  const createUser = async (input: NewUser) => {
    const user = await UserModel.create({
      ...input,
      _id: uuidv4(),
      password: hashPassword(input.password),
    });

    return toProfile(user);
  };

  const updateUser = async (id: string, input: Partial<Profile>) => {
    const user = await UserModel.findByIdAndUpdate(
      id,
      {
        $set: {
          username: input.username,
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          dob: input.dob,
          role: input.role,
          loginId: input.loginId,
          section: input.section,
          lastActivity: input.lastActivity,
          totalActivity: input.totalActivity,
          password: input.password ? hashPassword(input.password) : undefined,
        },
      },
      { returnDocument: "after", runValidators: true },
    );

    return toProfile(user);
  };

  const deleteUser = (id: string) => UserModel.deleteOne({ _id: id }).exec();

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
