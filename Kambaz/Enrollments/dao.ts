import model from "./model";

export default function EnrollmentsDao() {
  async function findCoursesForUser(userId: string) {
    const enrollments = await model.find({ user: userId }).populate("course");
    return enrollments.map((enrollment) => enrollment.course).filter(Boolean);
  }

  function isEnrolled(user: string, course: string) {
    return model.exists({ user, course });
  }

  async function findUsersForCourse(courseId: string) {
    const enrollments = await model.find({ course: courseId }).populate("user", "-password");
    return enrollments.map((enrollment) => enrollment.user).filter(Boolean);
  }

  async function enrollUserInCourse(userId: string, courseId: string) {
    const pair = { user: userId, course: courseId };
    // Imported enrollments may have IDs such as "1" instead of "123-RS101".
    const existing = await model.findOne(pair);
    if (existing) return existing;
    try {
      return await model.create({ ...pair, _id: `${userId}-${courseId}` });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === 11000) {
        const saved = await model.findOne(pair);
        if (saved) return saved;
      }
      throw error;
    }
  }

  function unenrollUserFromCourse(user: string, course: string) {
    return model.deleteOne({ user, course });
  }

  function unenrollAllUsersFromCourse(courseId: string) {
    return model.deleteMany({ course: courseId });
  }

  return {
    findCoursesForUser,
    findUsersForCourse,
    isEnrolled,
    enrollUserInCourse,
    unenrollUserFromCourse,
    unenrollAllUsersFromCourse,
  };
}