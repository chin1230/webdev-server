import "dotenv/config";
import express from "express";
import cors from "cors";
import session, { type SessionOptions } from "express-session";
import mongoose from "mongoose";

import Hello from "./Hello";
import Lab5 from "./Lab5/index";
import Lab6 from "./Lab6/index";

import db from "./Kambaz/Database";
import { refreshDatabase } from "./Kambaz/Database/persistence";
import EnrollmentRoutes from "./Kambaz/Enrollments/routes";
import UserRoutes from "./Kambaz/Users/routes";
import CourseRoutes from "./Kambaz/Courses/routes";
import ModuleRoutes from "./Kambaz/Modules/routes";
import AssignmentRoutes from "./Kambaz/Assignments/routes";
import QuizRoutes from "./Kambaz/Quizzes/routes";

const CONNECTION_STRING =
  process.env.DATABASE_CONNECTION_STRING ||
  "mongodb://127.0.0.1:27017/kambaz";

await mongoose.connect(CONNECTION_STRING);
console.log("MongoDB connected:", mongoose.connection.name);

const app = express();

const isProduction = process.env.SERVER_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error("SESSION_SECRET is required");
}

app.use(
  cors({
    credentials: true,
    origin: process.env.CLIENT_URL || "http://localhost:3000",
  }),
);

const sessionOptions: SessionOptions = {
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  },
};

if (isProduction) {
  sessionOptions.proxy = true;
}

app.use(session(sessionOptions));
app.use(express.json());

Lab5(app);
Lab6(app);
Hello(app);

app.use("/api", (req, res, next) => {
  const signedIn = Boolean(req.session.currentUser);

  res.once("finish", () => {
    const route = req.route?.path ?? "(unmatched)";
    console.log(
      `[A6] ${req.method} ${route} ${res.statusCode} signedIn=${signedIn}`,
    );
  });

  refreshDatabase();
  next();
});

UserRoutes(app);
EnrollmentRoutes(app);
CourseRoutes(app);
ModuleRoutes(app);
AssignmentRoutes(app);
QuizRoutes(app, db);

app.listen(process.env.PORT || 4000);