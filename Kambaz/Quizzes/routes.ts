import type { Express } from "express";
import { saveDatabase } from "../Database/persistence";
import { readOptions, readQuestion } from "./validation";
import AttemptRoutes, { settleExpired } from "./attempts";
import type Database from "../Database";
import type { QuizDates } from "../Database";
import QuizzesDao from "./dao";
import EnrollmentsDao from "../Enrollments/dao";
import CourseModel from "../Courses/model";

function isQuizDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string") return false;

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

export default function QuizRoutes(app: Express, db: typeof Database) {
  const dao = QuizzesDao(db);
  const enrollmentsDao = EnrollmentsDao();
  const quizzesPath = "/api/courses/:courseId/quizzes";

  app.use(quizzesPath, async (req, res, next) => {
    const user = req.session.currentUser;

    if (!user) {
      res.sendStatus(401);
      return;
    }

    const { courseId } = req.params;
    let belongsToCourse = false;

    if (user.role === "FACULTY") {
      belongsToCourse = Boolean(await CourseModel.exists({
        _id: courseId,
        createdBy: user._id,
      }));
    } else if (user.role === "STUDENT") {
      belongsToCourse = Boolean(await enrollmentsDao.isEnrolled(user._id, courseId));
    }

    if (!belongsToCourse) {
      res.sendStatus(403);
      return;
    }

    next();
  });

  app.get(quizzesPath, (req, res) => {
    const { courseId } = req.params;
    const user = req.session.currentUser;
    if (user?.role === "STUDENT") settleExpired(db, courseId, user._id);
    const quizzes = dao.findQuizzesForCourse(courseId);

    const rows = quizzes
      .filter((quiz) => user?.role === "FACULTY" || quiz.published)
      .map((quiz) => ({
        ...quiz,
        accessCode: user?.role === "FACULTY" ? quiz.accessCode : undefined,
        requiresCode: Boolean(quiz.accessCode),
        questionCount: 0,
        totalPoints: 0,
      }));

    const rowsById = new Map(rows.map((row) => [row._id, row]));

    for (const question of db.questions) {
      const row = rowsById.get(question.quiz);

      if (row) {
        row.questionCount += 1;
        row.totalPoints += question.points;
      }
    }

    res.set("Cache-Control", "private, no-store");

    if (user?.role !== "STUDENT") {
      res.json(rows);
      return;
    }

    const latestScores = new Map<string, { score: number; totalPoints: number }>();

    for (const attempt of db.quizAttempts) {
      if (attempt.course === courseId && attempt.student === user._id) {
        latestScores.set(attempt.quiz, {
          score: attempt.score,
          totalPoints: attempt.totalPoints,
        });
      }
    }

    res.json(
      rows.map((row) => ({
        ...row,
        latestScore: latestScores.get(row._id) ?? null,
      })),
    );
  });

  app.post(quizzesPath, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }

    const quiz = dao.createQuizForCourse(req.params.courseId);
    saveDatabase();
    res.status(201).json(quiz);
  });

  app.put(`${quizzesPath}/:quizId`, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }

    const { title, dates, publish = false, attemptSettings, options } = req.body ?? {};
    const settings = options === undefined ? null : readOptions(options);
    if (options !== undefined && !settings) {
      res.status(400).json({ message: "Check the quiz settings." });
      return;
    }

    if (typeof title !== "string" || !title.trim()) {
      res.status(400).json({ message: "Enter a quiz title." });
      return;
    }

    if (typeof publish !== "boolean") {
      res.status(400).json({ message: "publish must be true or false." });
      return;
    }

    if (
      attemptSettings !== undefined &&
      (typeof attemptSettings?.multipleAttempts !== "boolean" ||
        !Number.isSafeInteger(attemptSettings.maxAttempts) ||
        attemptSettings.maxAttempts < 1)
    ) {
      res.status(400).json({
        message: "Enter a positive whole number of attempts.",
      });
      return;
    }

    if (dates !== undefined) {
      if (
        !dates ||
        !isQuizDate(dates.availableFrom) ||
        !isQuizDate(dates.dueDate) ||
        !isQuizDate(dates.availableUntil)
      ) {
        res.status(400).json({ message: "Enter valid quiz dates." });
        return;
      }

      if (
        dates.availableFrom &&
        dates.availableUntil &&
        Date.parse(dates.availableFrom) > Date.parse(dates.availableUntil)
      ) {
        res.status(400).json({
          message: "Until must be on or after Available from.",
        });
        return;
      }
    }

    const { courseId, quizId } = req.params;
    const quiz = dao.updateQuizTitle(courseId, quizId, title.trim());

    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }

    if (dates) {
      quiz.availableFrom = dates.availableFrom;
      quiz.dueDate = dates.dueDate;
      quiz.availableUntil = dates.availableUntil;
    }

    if (attemptSettings !== undefined) {
      quiz.multipleAttempts = attemptSettings.multipleAttempts;
      quiz.maxAttempts = quiz.multipleAttempts ? attemptSettings.maxAttempts : 1;
    }

    if (settings) Object.assign(quiz, settings);
    if (publish) quiz.published = true;

    saveDatabase();
    res.json(quiz);
  });

  app.put(`${quizzesPath}/:quizId/published`, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }

    const published = req.body?.published;

    if (typeof published !== "boolean") {
      res.status(400).json({ message: "published must be true or false." });
      return;
    }

    const { courseId, quizId } = req.params;
    const quiz = dao.setQuizPublished(courseId, quizId, published);

    if (!quiz) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }

    saveDatabase();
    res.json(quiz);
  });

  app.get(`${quizzesPath}/:quizId/questions`, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }

    const { courseId, quizId } = req.params;
    const questions = dao.findQuestionsForQuiz(courseId, quizId);

    if (questions === null) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }

    res.json(questions);
  });

  const questionTypes = {
    "true-false": "TRUE_FALSE",
    "multiple-choice": "MULTIPLE_CHOICE",
    "fill-in-blank": "FILL_IN_BLANK",
  } as const;

  for (const [path, type] of Object.entries(questionTypes)) {
    app.post(`${quizzesPath}/:quizId/questions/${path}`, (req, res) => {
      if (req.session.currentUser?.role !== "FACULTY") {
        res.sendStatus(403);
        return;
      }
      const { courseId, quizId } = req.params;
      if (!dao.findQuizForCourse(courseId, quizId)) {
        res.sendStatus(404);
        return;
      }
      const question = readQuestion(req.body ?? {}, type, quizId);
      if (!question) {
        res
          .status(400)
          .json({ message: "Check the question, points, choices and correct answer." });
        return;
      }
      db.questions.push(question);
      saveDatabase();
      res.status(201).json(question);
    });
  }

  app.put(`${quizzesPath}/:quizId/questions/:questionId`, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }
    const { courseId, quizId, questionId } = req.params;
    const index = db.questions.findIndex((q) => q.quiz === quizId && q._id === questionId);
    if (index < 0 || !dao.findQuizForCourse(courseId, quizId)) {
      res.sendStatus(404);
      return;
    }
    const question = readQuestion(req.body ?? {}, req.body?.type, quizId, questionId);
    if (!question) {
      res
        .status(400)
        .json({ message: "Check the question, points, choices and correct answer." });
      return;
    }
    db.questions[index] = question;
    saveDatabase();
    res.json(question);
  });

  AttemptRoutes(app, db, quizzesPath);

  app.delete(`${quizzesPath}/:quizId`, (req, res) => {
    if (req.session.currentUser?.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }

    const { courseId, quizId } = req.params;

    if (!dao.deleteQuizForCourse(courseId, quizId)) {
      res.status(404).json({ message: "Quiz not found." });
      return;
    }

    db.drafts = db.drafts.filter((row) => row.quiz !== quizId || row.course !== courseId);
    saveDatabase();
    res.sendStatus(204);
  });
}