import { saveDatabase } from "../Database/persistence";
import type { Express, Request, Response } from "express";
import db from "../Database";
import CoursesDao from "./dao";
import EnrollmentsDao from "../Enrollments/dao";

export default function CourseRoutes(app: Express) {
  const dao = CoursesDao();
  const enrollmentsDao = EnrollmentsDao();

  const findAllCourses = async (req: Request, res: Response) => {
    const courses = await dao.findAllCourses();
    res.send(courses);
  };

  const findCourseById = async (
    req: Request<{ courseId: string }>,
    res: Response,
  ) => {
    const course = await dao.findCourseById(req.params.courseId);
    res.json(course);
  };

  const findCoursesForEnrolledUser = async (req: Request<{ userId: string }>, res: Response) => {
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
    const courses = await enrollmentsDao.findCoursesForUser(userId);
    res.json(courses);
  };

  const createCourse = async (req: Request, res: Response) => {
    const newCourse = await dao.createCourse(req.body);
    const currentUser = req.session.currentUser;
    if (currentUser) {
      try {
        await enrollmentsDao.enrollUserInCourse(currentUser._id, newCourse._id);
      } catch (error) {
        await dao.deleteCourse(newCourse._id);
        throw error;
      }
    }
    res.json(newCourse);
  };

  const deleteCourse = async (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;
    const removed = new Set(
      db.quizzes.filter((q) => q.course === courseId).map((q) => q._id),
    );
    const hasQuizData = removed.size > 0 ||
      db.quizAttempts.some((a) => a.course === courseId) ||
      db.drafts.some((a) => a.course === courseId);
    if (hasQuizData) {
      const user = req.session.currentUser;
      if (user?.role !== "FACULTY" ||
          !(await enrollmentsDao.isEnrolled(user._id, courseId))) {
        res.sendStatus(403);
        return;
      }
    }

    await enrollmentsDao.unenrollAllUsersFromCourse(courseId);
    const status = await dao.deleteCourse(courseId);
    if (hasQuizData) {
      db.quizzes = db.quizzes.filter((q) => q.course !== courseId);
      db.questions = db.questions.filter((q) => !removed.has(q.quiz));
      db.quizAttempts = db.quizAttempts.filter((a) => a.course !== courseId);
      db.drafts = db.drafts.filter((a) => a.course !== courseId);
      saveDatabase();
    }

    res.send(status);
  };

  const updateCourse = async (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;
    const courseUpdates = req.body;
    const status = await dao.updateCourse(courseId, courseUpdates);
    res.send(status);
  };

  app.get("/api/courses", findAllCourses);
  app.get("/api/courses/:courseId", findCourseById);
  app.get("/api/users/:userId/courses", findCoursesForEnrolledUser);
  app.get("/api/courses/:cid/users", async (req, res) => {
    const users = await enrollmentsDao.findUsersForCourse(req.params.cid);
    res.json(users);
  });
  app.post("/api/courses", createCourse);
  app.delete("/api/courses/:courseId", deleteCourse);
  app.put("/api/courses/:courseId", updateCourse);
}