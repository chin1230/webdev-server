import type { Express, Request, Response } from "express";
import { isPublicLabStudent, publicA6Lab } from "../Users/dao";
import CourseModel from "../Courses/model";
import EnrollmentsDao from "./dao";

type EnrollmentRequest = Request<{ uid: string; cid: string }>;

export default function EnrollmentRoutes(app: Express) {
  const dao = EnrollmentsDao();

  async function getUserId(req: EnrollmentRequest, res: Response) {
    const user = req.session.currentUser;

    if (!user) {
      const { uid } = req.params;

      if (
        publicA6Lab &&
        uid !== "current" &&
        (await isPublicLabStudent(uid))
      ) {
        return uid;
      }

      res.sendStatus(401);
      return;
    }

    const uid = req.params.uid === "current" ? user._id : req.params.uid;

    if (uid !== user._id || user.role !== "STUDENT") {
      res.sendStatus(403);
      return;
    }

    return uid;
  }

  const enrollUserInCourse = async (req: EnrollmentRequest, res: Response) => {
    const uid = await getUserId(req, res);
    if (!uid) return;

    const { cid } = req.params;

    if (!(await CourseModel.exists({ _id: cid }))) {
      res.status(404).json({ message: "Course not found" });
      return;
    }

    const status = await dao.enrollUserInCourse(uid, cid);
    res.send(status);
  };

  const unenrollUserFromCourse = async (
    req: EnrollmentRequest,
    res: Response,
  ) => {
    const uid = await getUserId(req, res);
    if (!uid) return;

    const status = await dao.unenrollUserFromCourse(uid, req.params.cid);
    res.send(status);
  };

  app.post("/api/users/:uid/courses/:cid", enrollUserInCourse);
  app.delete("/api/users/:uid/courses/:cid", unenrollUserFromCourse);
}