import { v4 as uuidv4 } from "uuid";
import type Database from "../Database";
import { defaultQuizSettings } from "../Database";
import type {
  FillInBlankQuestion,
  MultipleChoiceQuestion,
  TrueFalseQuestion,
} from "../Database";

export default function QuizzesDao(db: typeof Database) {
  function findQuizzesForCourse(courseId: string) {
    return db.quizzes.filter((quiz) => quiz.course === courseId);
  }

  function findQuizForCourse(courseId: string, quizId: string) {
    return db.quizzes.find(
      (quiz) => quiz.course === courseId && quiz._id === quizId,
    );
  }

  function findQuestionsForQuiz(courseId: string, quizId: string) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    return db.questions.filter((question) => question.quiz === quiz._id);
  }

  function findStudentAttempts(
    courseId: string,
    quizId: string,
    studentId: string,
  ) {
    return db.quizAttempts.filter(
      (attempt) =>
        attempt.course === courseId &&
        attempt.quiz === quizId &&
        attempt.student === studentId,
    );
  }

  function createQuizForCourse(courseId: string) {
    const quiz = {
      _id: uuidv4(),
      course: courseId,
      title: "Untitled Quiz",
      published: false,
      ...defaultQuizSettings,
    };

    db.quizzes.push(quiz);
    return quiz;
  }

  function updateQuizTitle(courseId: string, quizId: string, title: string) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    quiz.title = title;
    return quiz;
  }

  function setQuizPublished(
    courseId: string,
    quizId: string,
    published: boolean,
  ) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    quiz.published = published;
    return quiz;
  }

  function createTrueFalseQuestion(
    courseId: string,
    quizId: string,
    input: Pick<
      TrueFalseQuestion,
      "title" | "prompt" | "points" | "correctAnswer"
    >,
  ) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    const question: TrueFalseQuestion = {
      _id: uuidv4(),
      quiz: quiz._id,
      type: "TRUE_FALSE",
      title: input.title,
      prompt: input.prompt,
      points: input.points,
      correctAnswer: input.correctAnswer,
    };

    db.questions.push(question);
    return question;
  }

  function createMultipleChoiceQuestion(
    courseId: string,
    quizId: string,
    input: {
      title: string;
      prompt: string;
      points: number;
      choices: string[];
      correctIndex: number;
    },
  ) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    const choices = input.choices.map((text) => ({
      _id: uuidv4(),
      text,
    }));

    const question: MultipleChoiceQuestion = {
      _id: uuidv4(),
      quiz: quiz._id,
      type: "MULTIPLE_CHOICE",
      title: input.title,
      prompt: input.prompt,
      points: input.points,
      choices,
      correctAnswer: choices[input.correctIndex]._id,
    };

    db.questions.push(question);
    return question;
  }

  function createFillInBlankQuestion(
    courseId: string,
    quizId: string,
    input: Pick<
      FillInBlankQuestion,
      "title" | "prompt" | "points" | "acceptedAnswers"
    >,
  ) {
    const quiz = findQuizForCourse(courseId, quizId);

    if (!quiz) {
      return null;
    }

    const question: FillInBlankQuestion = {
      _id: uuidv4(),
      quiz: quiz._id,
      type: "FILL_IN_BLANK",
      title: input.title,
      prompt: input.prompt,
      points: input.points,
      acceptedAnswers: input.acceptedAnswers,
    };

    db.questions.push(question);
    return question;
  }

  function deleteQuizForCourse(courseId: string, quizId: string) {
    const quiz = findQuizForCourse(courseId, quizId);
    if (!quiz) return false;

    db.quizzes = db.quizzes.filter((item) => item !== quiz);
    db.questions = db.questions.filter((question) => question.quiz !== quizId);
    db.quizAttempts = db.quizAttempts.filter(
      (attempt) => attempt.course !== courseId || attempt.quiz !== quizId,
    );

    return true;
  }

  return {
    findQuizzesForCourse,
    findQuizForCourse,
    findQuestionsForQuiz,
    findStudentAttempts,
    createQuizForCourse,
    updateQuizTitle,
    setQuizPublished,
    createTrueFalseQuestion,
    createMultipleChoiceQuestion,
    createFillInBlankQuestion,
    deleteQuizForCourse,
  };
}