import { saveDatabase } from "../Database/persistence";
import type { Express, Request, Response } from "express";
import type Database from "../Database";
import CoursesDao from "./dao";
import EnrollmentsDao from "../Enrollments/dao";

export default function CourseRoutes(app: Express, db: typeof Database) {
  const dao = CoursesDao(db);
  const enrollmentsDao = EnrollmentsDao(db);

  function canEdit(user: { _id: string; role: string } | undefined, course: string) {
    return (
      user?.role === "FACULTY" &&
      db.enrollments.some((e) => e.user === user._id && e.course === course)
    );
  }

  const findAllCourses = (req: Request, res: Response) => {
    res.json(dao.findAllCourses());
  };

  const findCoursesForEnrolledUser = (req: Request<{ userId: string }>, res: Response) => {
    let { userId } = req.params;

    if (userId === "current") {
      const currentUser = req.session.currentUser;

      if (!currentUser) {
        res.sendStatus(401);
        return;
      }

      userId = currentUser._id;
    }

    if (req.session.currentUser?._id !== userId) {
      res.sendStatus(403);
      return;
    }
    res.json(dao.findCoursesForEnrolledUser(userId));
  };

  const createCourse = (req: Request, res: Response) => {
    const currentUser = req.session.currentUser;

    if (!currentUser) {
      res.sendStatus(401);
      return;
    }

    if (currentUser.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }
    const newCourse = dao.createCourse(req.body);

    enrollmentsDao.enrollUserInCourse(currentUser._id, newCourse._id);

    saveDatabase();
    res.json(newCourse);
  };

  const deleteCourse = (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;

    if (!canEdit(req.session.currentUser, courseId)) {
      res.sendStatus(403);
      return;
    }
    dao.deleteCourse(courseId);
    const removed = new Set(
      db.quizzes.filter((q) => q.course === courseId).map((q) => q._id),
    );
    db.quizzes = db.quizzes.filter((q) => q.course !== courseId);
    db.questions = db.questions.filter((q) => !removed.has(q.quiz));
    db.quizAttempts = db.quizAttempts.filter((a) => a.course !== courseId);
    db.drafts = db.drafts.filter((a) => a.course !== courseId);
    saveDatabase();

    res.sendStatus(200);
  };

  const updateCourse = (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;
    if (!canEdit(req.session.currentUser, courseId)) {
      res.sendStatus(403);
      return;
    }
    const saved = dao.updateCourse(courseId, req.body);

    if (!saved) {
      res.status(404).json({
        message: "Course not found",
      });
      return;
    }

    saveDatabase();
    res.json(saved);
  };

  app.get("/api/courses", findAllCourses);
  app.get("/api/users/:userId/courses", findCoursesForEnrolledUser);
  app.post("/api/users/current/courses", createCourse);
  app.delete("/api/courses/:courseId", deleteCourse);
  app.put("/api/courses/:courseId", updateCourse);
}
