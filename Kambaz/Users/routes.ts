import type { Express, Request, Response } from "express";
import type Database from "../Database";
import UsersDao, { publicA6Lab } from "./dao";

type User = (typeof Database.users)[number];

export default function UserRoutes(app: Express) {
  const dao = UsersDao();

  const startSession = (req: Request, res: Response, user: User) => {
    req.session.regenerate((error) => {
      if (error) {
        res.status(500).json({ message: "Unable to create session" });
        return;
      }

      const profile = { ...user, password: "" };
      req.session.currentUser = profile;
      res.json(profile);
    });
  };

  const signup = async (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      res.status(400).json({ message: "Username and password are required" });
      return;
    }

    const name = username.trim();
    const existingUser = await dao.findUserByUsername(name);

    if (existingUser) {
      res.status(400).json({ message: "Username already in use" });
      return;
    }

    const role = req.body.role ?? "STUDENT";

    if (role !== "STUDENT" && role !== "FACULTY") {
      res.status(400).json({ message: "Choose Student or Faculty." });
      return;
    }

    const newUser: Parameters<typeof dao.createUser>[0] = {
      role,
      username: name,
      password,
    };

    for (const field of ["firstName", "lastName", "email", "section"] as const) {
      const value = req.body[field];

      if (value === undefined) continue;

      if (typeof value !== "string") {
        res.status(400).json({ message: `Invalid ${field}` });
        return;
      }

      newUser[field] = value.trim();
    }

    const user = await dao.createUser(newUser, true);
    startSession(req, res, user);
  };

  const signin = async (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      res.status(400).json({ message: "Username and password are required" });
      return;
    }

    const user = await dao.findUserByCredentials(username.trim(), password);

    if (!user) {
      res.status(401).json({ message: "Invalid username or password" });
      return;
    }

    startSession(req, res, user);
  };

  const updateUser = async (
    req: Request<{ userId: string }>,
    res: Response,
  ) => {
    const { userId } = req.params;
    const sessionUser = req.session.currentUser;
    const practiceOnly = publicA6Lab && !sessionUser;

    if (!sessionUser && !practiceOnly) {
      res.status(401).json({ message: "Not signed in" });
      return;
    }

    const actor = sessionUser ? await dao.findUserById(sessionUser._id) : null;

    if (sessionUser && !actor) {
      delete req.session.currentUser;
      res.status(401).json({ message: "Please sign in again" });
      return;
    }

    const isSelf = actor?._id === userId;
    const isAdmin = actor?.role === "ADMIN";

    if (!isSelf && !isAdmin && !practiceOnly) {
      res.status(403).json({
        message: "You can only update your own profile",
      });
      return;
    }

    const input = req.body ?? {};
    const changes: Parameters<typeof dao.updateUser>[1] = {};

    for (const key of ["firstName", "lastName", "email", "section"] as const) {
      const value = input[key];

      if (value === undefined) continue;

      if (typeof value !== "string") {
        res.status(400).json({ message: `Invalid ${key}` });
        return;
      }

      changes[key] = value.trim();
    }

    if (isAdmin && input.role !== undefined) {
      const roles = ["STUDENT", "TA", "FACULTY", "ADMIN", "USER"] as const;
      const role = roles.find((item) => item === input.role);

      if (!role) {
        res.status(400).json({ message: "Invalid role" });
        return;
      }

      changes.role = role;
    }

    if (isSelf && input.username !== undefined) {
      if (typeof input.username !== "string" || !input.username.trim()) {
        res.status(400).json({ message: "Enter a username." });
        return;
      }

      changes.username = input.username.trim();
    }

    if (isSelf && input.password !== undefined) {
      if (typeof input.password !== "string") {
        res.status(400).json({ message: "Invalid password" });
        return;
      }

      if (input.password) {
        changes.password = input.password;
      }
    }

    if (isSelf && input.dob !== undefined) {
      if (
        typeof input.dob !== "string" ||
        (input.dob !== "" && Number.isNaN(Date.parse(input.dob)))
      ) {
        res.status(400).json({ message: "Invalid date of birth" });
        return;
      }

      changes.dob = input.dob;
    }

    try {
      if (practiceOnly && !Object.keys(changes).length) {
        res.status(400).json({ message: "Enter a profile field to update" });
        return;
      }

      const result = await dao.updateUser(userId, changes, practiceOnly);

      if (practiceOnly && !result.matchedCount) {
        res.sendStatus(404);
        return;
      }

      const saved = await dao.findUserById(userId);

      if (!saved) {
        res.status(404).json({ message: "User not found" });
        return;
      }

      if (isSelf) {
        req.session.currentUser = saved;
      }

      res.json(saved);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === 11000) {
        res.status(400).json({ message: "Username already in use" });
        return;
      }

      throw error;
    }
  };

  const profile = (req: Request, res: Response) => {
    const currentUser = req.session.currentUser;

    if (!currentUser) {
      res.status(401).json({ message: "Not signed in" });
      return;
    }

    res.json(currentUser);
  };

  const signout = (req: Request, res: Response) => {
    req.session.destroy((error) => {
      if (error) {
        res.status(500).json({ message: "Unable to sign out" });
        return;
      }

      res.clearCookie("connect.sid", { path: "/" });
      res.sendStatus(200);
    });
  };

  const findAllUsers = async (req: Request, res: Response) => {
    const { role, name } = req.query;

    if (typeof role === "string" && role.trim()) {
      res.json(await dao.findUsersByRole(role.trim()));
      return;
    }

    if (typeof name === "string" && name.trim()) {
      res.json(await dao.findUsersByPartialName(name.trim()));
      return;
    }

    res.json(await dao.findAllUsers());
  };

  app.get("/api/users", findAllUsers);

  app.post("/api/users", async (req, res) => {
    const currentUser = req.session.currentUser;
    const practiceOnly = publicA6Lab && !currentUser;

    if (!currentUser && !practiceOnly) {
      res.sendStatus(401);
      return;
    }

    const admin = currentUser ? await dao.findUserById(currentUser._id) : null;

    if (!practiceOnly && admin?.role !== "ADMIN") {
      res.sendStatus(403);
      return;
    }

    const input = req.body ?? {};
    const { username, password } = input;

    if (
      typeof username !== "string" ||
      !username.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      res.status(400).json({ message: "Username and password are required" });
      return;
    }

    const roles = ["STUDENT", "TA", "FACULTY", "ADMIN"] as const;
    const role = roles.find((value) => value === (input.role ?? "STUDENT"));

    if (!role || (practiceOnly && role !== "STUDENT")) {
      res.status(400).json({ message: "Invalid role" });
      return;
    }

    const newUser: Parameters<typeof dao.createUser>[0] = {
      username: username.trim(),
      password,
      role,
    };

    for (const field of ["firstName", "lastName", "email", "section"] as const) {
      const value = input[field];

      if (value === undefined) continue;

      if (typeof value !== "string") {
        res.status(400).json({ message: `Invalid ${field}` });
        return;
      }

      newUser[field] = value.trim();
    }

    try {
      const saved = await dao.createUser(newUser, practiceOnly);
      res.status(201).json(saved);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === 11000) {
        res.status(409).json({ message: "Username already in use" });
        return;
      }

      throw error;
    }
  });

  app.post("/api/users/signup", signup);
  app.post("/api/users/signin", signin);
  app.post("/api/users/signout", signout);
  app.put("/api/users/:userId", updateUser);

  // 固定路径 /profile 要注册在 /:userId 之前。
  app.get("/api/users/profile", profile);

  app.get("/api/users/:userId", async (req, res) => {
    const user = await dao.findUserById(req.params.userId);

    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    res.json(user);
  });

  app.delete("/api/users/:userId", async (req, res) => {
    const currentUser = req.session.currentUser;

    if (!currentUser && !publicA6Lab) {
      res.sendStatus(401);
      return;
    }

    const admin = currentUser ? await dao.findUserById(currentUser._id) : null;
    const practiceOnly = publicA6Lab && admin?.role !== "ADMIN";

    if (!practiceOnly && admin?.role !== "ADMIN") {
      res.sendStatus(403);
      return;
    }

    const { userId } = req.params;
    const deletedUser = await dao.deleteUser(userId, practiceOnly);

    if (!deletedUser) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (userId === currentUser?._id) {
      delete req.session.currentUser;
    }

    res.json(deletedUser);
  });
}