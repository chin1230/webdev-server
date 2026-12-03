import { randomUUID } from "node:crypto";
import {
  answerPolicies,
  assignmentGroups,
  quizTypes,
  type QuizOptions,
  type QuizQuestion,
} from "../Database";

export function readOptions(input: QuizOptions): QuizOptions | null {
  if (
    !input ||
    !quizTypes.includes(input.quizType) ||
    !assignmentGroups.includes(input.assignmentGroup) ||
    !answerPolicies.includes(input.showAnswers) ||
    typeof input.description !== "string" ||
    typeof input.accessCode !== "string" ||
    (input.timeLimit !== null &&
      (!Number.isSafeInteger(input.timeLimit) ||
        input.timeLimit < 1 ||
        input.timeLimit > 10080))
  )
    return null;
  const flags = [
    input.shuffleAnswers,
    input.oneAtATime,
    input.lockQuestions,
    input.webcamRequired,
  ];
  if (flags.some((value) => typeof value !== "boolean")) return null;
  return {
    quizType: input.quizType,
    assignmentGroup: input.assignmentGroup,
    description: input.description,
    shuffleAnswers: input.shuffleAnswers,
    timeLimit: input.timeLimit,
    showAnswers: input.showAnswers,
    accessCode: input.accessCode.trim(),
    oneAtATime: input.oneAtATime || input.lockQuestions,
    lockQuestions: input.lockQuestions,
    webcamRequired: input.webcamRequired,
  };
}

function textList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string" && item.trim())
  );
}

export function readQuestion(
  body: Record<string, unknown>,
  type: string,
  quiz: string,
  id = randomUUID() as string,
): QuizQuestion | null {
  const { title, prompt, points } = body;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    typeof prompt !== "string" ||
    !prompt.trim() ||
    typeof points !== "number" ||
    !Number.isFinite(points) ||
    points < 0
  )
    return null;
  const common = { _id: id, quiz, title: title.trim(), prompt: prompt.trim(), points };
  if (type === "TRUE_FALSE" && typeof body.correctAnswer === "boolean") {
    return { ...common, type, correctAnswer: body.correctAnswer };
  }
  if (
    type === "FILL_IN_BLANK" &&
    textList(body.acceptedAnswers) &&
    body.acceptedAnswers.length
  ) {
    return {
      ...common,
      type,
      acceptedAnswers: body.acceptedAnswers.map((text) => text.trim()),
    };
  }
  if (type === "MULTIPLE_CHOICE" && textList(body.choices) && body.choices.length >= 2) {
    const index = body.correctIndex;
    if (
      typeof index !== "number" ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= body.choices.length
    )
      return null;
    const choices = body.choices.map((text) => ({ _id: randomUUID(), text: text.trim() }));
    return { ...common, type, choices, correctAnswer: choices[index]._id };
  }
  return null;
}
