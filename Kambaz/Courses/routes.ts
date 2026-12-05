import { saveDatabase } from "../Database/persistence";
import type { Express, Request, Response } from "express";
import db from "../Database";
import CoursesDao from "./dao";
import CourseModel from "./model";
import { publicA6Lab } from "../Users/dao";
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
    const courses = req.session.currentUser.role === "FACULTY"
      ? await CourseModel.find({ createdBy: userId })
      : await enrollmentsDao.findCoursesForUser(userId);
    res.json(courses);
  };

  function courseFields(input: Record<string, unknown>) {
    const keys = [
      "name", "number", "description", "image", "department",
      "credits", "startDate", "endDate", "term",
    ];
    return Object.fromEntries(
      keys.filter((key) => Object.hasOwn(input, key)).map((key) => [key, input[key]]),
    );
  }

  const createCourse = async (req: Request, res: Response) => {
    const user = req.session.currentUser;
    const labCourse = !user && publicA6Lab;

    if (!labCourse && user?.role !== "FACULTY") {
      res.sendStatus(user ? 403 : 401);
      return;
    }

    const newCourse = await dao.createCourse({
      ...courseFields(req.body ?? {}),
      createdBy: user?._id,
      publicLabCourse: labCourse,
    });

    if (user) {
      try {
        await enrollmentsDao.enrollUserInCourse(user._id, newCourse._id);
      } catch (error) {
        await dao.deleteCourse(newCourse._id);
        throw error;
      }
    }
    res.json(newCourse);
  };

  async function mayEdit(courseId: string, req: Request, res: Response) {
    const course = await CourseModel.findById(courseId);
    if (!course) {
      res.sendStatus(404);
      return false;
    }

    const user = req.session.currentUser;
    if (user?.role === "FACULTY" && course.createdBy === user._id) return true;
    if (!user && publicA6Lab && course.publicLabCourse && !course.createdBy) return true;

    res.sendStatus(user ? 403 : 401);
    return false;
  }

  const deleteCourse = async (req: Request<{ courseId: string }>, res: Response) => {
    const { courseId } = req.params;
    if (!(await mayEdit(courseId, req, res))) return;
    const removed = new Set(
      db.quizzes.filter((q) => q.course === courseId).map((q) => q._id),
    );
    const hasQuizData = removed.size > 0 ||
      db.quizAttempts.some((a) => a.course === courseId) ||
      db.drafts.some((a) => a.course === courseId);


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
    if (!(await mayEdit(courseId, req, res))) return;
    const courseUpdates = courseFields(req.body ?? {});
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