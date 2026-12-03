import type { QuizAnswers, QuizQuestion } from "../Database";

function isCorrectAnswer(
  question: QuizQuestion,
  answer: boolean | string | undefined,
) {
  if (question.type !== "FILL_IN_BLANK") {
    return answer === question.correctAnswer;
  }

  if (typeof answer !== "string") {
    return false;
  }

  const text = answer.trim().toLowerCase();

  if (!text) {
    return false;
  }

  return question.acceptedAnswers.some(
    (accepted) => accepted.trim().toLowerCase() === text,
  );
}

export function gradeQuizWithFeedback(
  questions: QuizQuestion[],
  answers: QuizAnswers,
) {
  const correctByQuestion: Record<string, boolean> = {};
  let score = 0;
  let totalPoints = 0;

  for (const question of questions) {
    totalPoints += question.points;

    const correct = isCorrectAnswer(question, answers[question._id]);
    correctByQuestion[question._id] = correct;

    if (correct) {
      score += question.points;
    }
  }

  return { score, totalPoints, correctByQuestion };
}

export function gradeQuiz(questions: QuizQuestion[], answers: QuizAnswers) {
  const { score, totalPoints } = gradeQuizWithFeedback(questions, answers);
  return { score, totalPoints };
}