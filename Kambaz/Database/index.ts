import courses from "./courses.json";
import modules from "./modules.json";
import assignments from "./assignments.json";
import users from "./users.json";
import enrollments from "./enrollments.json";
import savedQuizzes from "./quizzes.json";

export type QuizDates = {
  availableFrom: string | null;
  dueDate: string | null;
  availableUntil: string | null;
};

export const defaultQuizDates: QuizDates = {
  availableFrom: null,
  dueDate: null,
  availableUntil: null,
};

export const quizTypes = [
  "Graded Quiz",
  "Practice Quiz",
  "Graded Survey",
  "Ungraded Survey",
] as const;
export const assignmentGroups = ["Quizzes", "Exams", "Assignments", "Project"] as const;
export const answerPolicies = ["Never", "After submission", "After closing"] as const;

export type QuizOptions = {
  description: string;
  quizType: (typeof quizTypes)[number];
  assignmentGroup: (typeof assignmentGroups)[number];
  shuffleAnswers: boolean;
  timeLimit: number | null;
  showAnswers: (typeof answerPolicies)[number];
  accessCode: string;
  oneAtATime: boolean;
  webcamRequired: boolean;
  lockQuestions: boolean;
};

export const defaultOptions: QuizOptions = {
  description: "",
  quizType: "Graded Quiz",
  assignmentGroup: "Quizzes",
  shuffleAnswers: true,
  timeLimit: 20,
  showAnswers: "Never",
  accessCode: "",
  oneAtATime: true,
  webcamRequired: false,
  lockQuestions: false,
};

export const defaultQuizSettings = {
  ...defaultOptions,
  ...defaultQuizDates,
  multipleAttempts: false,
  maxAttempts: 1,
};

export type QuizRecord = typeof defaultQuizSettings & {
  _id: string;
  course: string;
  title: string;
  published: boolean;
};

const quizzes: QuizRecord[] = (savedQuizzes as QuizRecord[]).map((quiz) => ({
  ...defaultQuizSettings,
  ...quiz,
}));

export type TrueFalseQuestion = {
  _id: string;
  quiz: string;
  type: "TRUE_FALSE";
  title: string;
  prompt: string;
  points: number;
  correctAnswer: boolean;
};

export type MultipleChoiceQuestion = {
  _id: string;
  quiz: string;
  type: "MULTIPLE_CHOICE";
  title: string;
  prompt: string;
  points: number;
  choices: { _id: string; text: string }[];
  correctAnswer: string;
};

export type FillInBlankQuestion = {
  _id: string;
  quiz: string;
  type: "FILL_IN_BLANK";
  title: string;
  prompt: string;
  points: number;
  acceptedAnswers: string[];
};

export type QuizQuestion = TrueFalseQuestion | MultipleChoiceQuestion | FillInBlankQuestion;

export type QuizAnswers = Record<string, boolean | string>;

type AttemptQuestionField = "_id" | "type" | "title" | "prompt" | "points";

export type AttemptQuestion =
  | Pick<TrueFalseQuestion | FillInBlankQuestion, AttemptQuestionField>
  | Pick<MultipleChoiceQuestion, AttemptQuestionField | "choices">;

export type QuizAttempt = {
  _id: string;
  course: string;
  quiz: string;
  student: string;
  answers: QuizAnswers;
  score: number;
  totalPoints: number;
  submittedAt: string;
  answerKey?: Record<string, string>;
  correctByQuestion?: Record<string, boolean>;
  questions?: AttemptQuestion[];
};

export type QuizDraft = {
  _id: string;
  course: string;
  quiz: string;
  student: string;
  questions: QuizQuestion[];
  answers: QuizAnswers;
  cursor: number;
  revision: number;
  expiresAt: number | null;
  oneAtATime: boolean;
  lockQuestions: boolean;
};
const drafts: QuizDraft[] = [];
const questions: QuizQuestion[] = [];
const quizAttempts: QuizAttempt[] = [];

export default {
  courses,
  modules,
  assignments,
  users,
  enrollments,
  quizzes,
  questions,
  quizAttempts,
  drafts,
};
