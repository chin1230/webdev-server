import type { Express, Request, Response } from "express";
import { randomInt, randomUUID } from "node:crypto";
import type Database from "../Database";
import type {
  QuizAnswers,
  QuizAttempt,
  QuizDraft,
  QuizQuestion,
  QuizRecord,
} from "../Database";
import { saveDatabase } from "../Database/persistence";
import { gradeQuizWithFeedback } from "./grading";

type DB = typeof Database;

function publicQuestion(q: QuizQuestion) {
  const base = { _id: q._id, title: q.title, prompt: q.prompt, points: q.points };
  if (q.type === "MULTIPLE_CHOICE") return { ...base, type: q.type, choices: q.choices };
  return { ...base, type: q.type };
}

function questionKey(q: QuizQuestion) {
  if (q.type === "TRUE_FALSE") return q.correctAnswer ? "True" : "False";
  if (q.type === "FILL_IN_BLANK") return q.acceptedAnswers.join(" / ");
  return q.choices.find((c) => c._id === q.correctAnswer)?.text ?? "";
}

function orderedQuestions(db: DB, quiz: QuizRecord) {
  const questions = structuredClone(db.questions.filter((q) => q.quiz === quiz._id));
  if (quiz.shuffleAnswers) {
    for (const q of questions) {
      if (q.type !== "MULTIPLE_CHOICE") continue;
      for (let i = q.choices.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [q.choices[i], q.choices[j]] = [q.choices[j], q.choices[i]];
      }
    }
  }
  return questions;
}

function permittedAnswers(questions: QuizQuestion[], input: unknown): QuizAnswers | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const result: QuizAnswers = {};
  for (const [id, answer] of Object.entries(input)) {
    const q = questions.find((item) => item._id === id);
    if (!q) return null;
    if (q.type === "TRUE_FALSE" && typeof answer === "boolean") result[id] = answer;
    else if (q.type === "FILL_IN_BLANK" && typeof answer === "string") result[id] = answer;
    else if (q.type === "MULTIPLE_CHOICE" && q.choices.some((c) => c._id === answer))
      result[id] = answer;
    else return null;
  }
  return result;
}

function grade(questions: QuizQuestion[], answers: QuizAnswers) {
  return {
    ...gradeQuizWithFeedback(questions, answers),
    questions: questions.map(publicQuestion),
    answerKey: Object.fromEntries(questions.map((q) => [q._id, questionKey(q)])),
  };
}

function finish(db: DB, draft: QuizDraft, time: number) {
  const attempt: QuizAttempt = {
    _id: draft._id,
    course: draft.course,
    quiz: draft.quiz,
    student: draft.student,
    answers: draft.answers,
    submittedAt: new Date(time).toISOString(),
    ...grade(draft.questions, draft.answers),
  };
  db.quizAttempts.push(attempt);
  db.drafts = db.drafts.filter((row) => row !== draft);
  return attempt;
}

function unavailable(quiz: QuizRecord) {
  if (quiz.availableFrom && Date.now() < Date.parse(quiz.availableFrom))
    return "This quiz is not open yet.";
  if (quiz.availableUntil && Date.now() >= Date.parse(quiz.availableUntil))
    return "This quiz is closed.";
  return "";
}

export function settleExpired(db: DB, course: string, student: string) {
  let changed = false;
  for (const draft of db.drafts.filter(
    (r) => r.course === course && r.student === student,
  )) {
    const quiz = db.quizzes.find((q) => q._id === draft.quiz && q.course === course);
    if (!quiz) continue;
    const until = quiz.availableUntil ? Date.parse(quiz.availableUntil) : Infinity;
    if (
      draft.expiresAt !== null &&
      draft.expiresAt < until &&
      Date.now() >= draft.expiresAt
    ) {
      finish(db, draft, draft.expiresAt);
      changed = true;
    } else if (Date.now() >= until || !quiz.published) {
      db.drafts = db.drafts.filter((row) => row !== draft);
      changed = true;
    }
  }
  if (changed) saveDatabase();
}

function publicResult(attempt: QuizAttempt, quiz: QuizRecord, preview = false) {
  const reveal =
    preview ||
    quiz.showAnswers === "After submission" ||
    (quiz.showAnswers === "After closing" &&
      quiz.availableUntil &&
      Date.now() >= Date.parse(quiz.availableUntil));
  return {
    answers: attempt.answers,
    score: attempt.score,
    totalPoints: attempt.totalPoints,
    submittedAt: attempt.submittedAt,
    correctByQuestion: attempt.correctByQuestion ?? null,
    answerKey: reveal ? (attempt.answerKey ?? null) : null,
  };
}

export default function AttemptRoutes(app: Express, db: DB, prefix: string) {
  const root = prefix + "/:quizId";
  type Context = {
    quiz: QuizRecord;
    student: string;
    attempts: QuizAttempt[];
    draft?: QuizDraft;
    limit: number;
  };

  function context(req: Request, res: Response, preview = false): Context | null {
    res.set("Cache-Control", "private, no-store");
    const user = req.session.currentUser;
    if (!user || user.role !== (preview ? "FACULTY" : "STUDENT")) {
      res.sendStatus(403);
      return null;
    }
    const quiz = db.quizzes.find(
      (q) => q._id === req.params.quizId && q.course === req.params.courseId,
    );
    if (!quiz || (!preview && !quiz.published)) {
      res.sendStatus(404);
      return null;
    }
    if (!preview) settleExpired(db, quiz.course, user._id);
    const mine = (row: { course: string; quiz: string; student: string }) =>
      row.course === quiz.course && row.quiz === quiz._id && row.student === user._id;
    return {
      quiz,
      student: user._id,
      limit: quiz.multipleAttempts ? quiz.maxAttempts : 1,
      attempts: preview ? [] : db.quizAttempts.filter(mine),
      draft: preview ? undefined : db.drafts.find(mine),
    };
  }

  function view(ctx: Context, attempt?: QuizAttempt, draft?: QuizDraft) {
    const { quiz } = ctx;
    return {
      _id: quiz._id,
      title: quiz.title,
      published: quiz.published,
      availableFrom: quiz.availableFrom,
      availableUntil: quiz.availableUntil,
      description: quiz.description,
      requiresCode: Boolean(quiz.accessCode),
      webcamRequired: quiz.webcamRequired,
      timeLimit: quiz.timeLimit,
      showAnswers: quiz.showAnswers,
      oneAtATime: draft?.oneAtATime ?? quiz.oneAtATime,
      lockQuestions: draft?.lockQuestions ?? quiz.lockQuestions,
      attemptsUsed: ctx.attempts.length,
      attemptsAllowed: ctx.limit,
      questions: draft?.questions.map(publicQuestion) ?? attempt?.questions ?? [],
      latestAttempt: attempt ? publicResult(attempt, quiz) : null,
      draft: draft
        ? {
            id: draft._id,
            expiresAt: draft.expiresAt,
            answers: draft.answers,
            cursor: draft.cursor,
            revision: draft.revision,
          }
        : null,
    };
  }

  function mayStart(ctx: Context, res: Response) {
    const message = unavailable(ctx.quiz);
    if (message) {
      res.status(403).json({ message });
      return false;
    }
    if (ctx.attempts.length >= ctx.limit) {
      res.status(409).json({ message: "All attempts have been used." });
      return false;
    }
    return true;
  }

  app.get(root + "/take", (req, res) => {
    const ctx = context(req, res);
    if (!ctx) return;
    const retake = req.query.mode === "retake";
    const attempt = ctx.attempts.at(-1);
    if (req.query.mode === "review" && attempt) {
      res.json(view(ctx, attempt));
      return;
    }
    if (retake || !attempt) {
      if (!mayStart(ctx, res)) return;
      res.json(view(ctx, undefined, ctx.draft));
      return;
    }
    if (ctx.draft && !unavailable(ctx.quiz)) res.json(view(ctx, undefined, ctx.draft));
    else res.json(view(ctx, attempt));
  });

  app.post(root + "/start", (req, res) => {
    const ctx = context(req, res);
    if (!ctx || !mayStart(ctx, res)) return;
    if (ctx.draft) {
      res.json(view(ctx, undefined, ctx.draft));
      return;
    }
    const { quiz } = ctx;
    if (quiz.accessCode && req.body?.accessCode !== quiz.accessCode) {
      res.status(403).json({ message: "Incorrect access code." });
      return;
    }
    const questions = orderedQuestions(db, quiz);
    if (!questions.length) {
      res.status(400).json({ message: "This quiz has no questions yet." });
      return;
    }
    const draft: QuizDraft = {
      _id: randomUUID(),
      course: quiz.course,
      quiz: quiz._id,
      student: ctx.student,
      questions,
      answers: {},
      cursor: 0,
      revision: 0,
      oneAtATime: quiz.oneAtATime,
      lockQuestions: quiz.lockQuestions,
      expiresAt: quiz.timeLimit === null ? null : Date.now() + quiz.timeLimit * 60000,
    };
    db.drafts.push(draft);
    saveDatabase();
    res.json(view(ctx, undefined, draft));
  });

  for (const action of ["progress", "submit"] as const) {
    app.post(root + "/" + action, (req, res) => {
      const ctx = context(req, res);
      if (!ctx) return;
      if (
        action === "submit" &&
        ctx.attempts.at(-1)?._id === req.body?.draftId &&
        ctx.attempts.length
      ) {
        res.json(view(ctx, ctx.attempts.at(-1)));
        return;
      }
      if (!mayStart(ctx, res)) return;
      const d = ctx.draft;
      if (!d || req.body?.draftId !== d._id || req.body?.revision !== d.revision) {
        res
          .status(409)
          .json({ message: "This attempt changed. Reload the latest saved answers." });
        return;
      }
      const changes = permittedAnswers(d.questions, req.body?.answers);
      if (!changes) {
        res.status(400).json({ message: "Invalid question or answer." });
        return;
      }
      const current = d.questions[d.cursor];
      if (d.oneAtATime && Object.keys(changes).some((id) => id !== current?._id)) {
        res.status(400).json({ message: "Save only the current question." });
        return;
      }
      const cursor = req.body.cursor ?? d.cursor;
      if (
        !Number.isInteger(cursor) ||
        cursor < 0 ||
        cursor >= d.questions.length ||
        (d.oneAtATime &&
          (Math.abs(cursor - d.cursor) > 1 || (d.lockQuestions && cursor < d.cursor)))
      ) {
        res.status(400).json({ message: "Invalid question navigation." });
        return;
      }
      if (action === "submit" && d.oneAtATime && d.cursor !== d.questions.length - 1) {
        res.status(400).json({ message: "Visit the last question before submitting." });
        return;
      }
      Object.assign(d.answers, changes);
      d.cursor = cursor;
      d.revision++;
      if (action === "submit") {
        const attempt = finish(db, d, Date.now());
        ctx.attempts.push(attempt);
        saveDatabase();
        res.json(view(ctx, attempt));
      } else {
        saveDatabase();
        res.json({ revision: d.revision, cursor: d.cursor });
      }
    });
  }

  app.get(root + "/preview", (req, res) => {
    const ctx = context(req, res, true);
    if (!ctx) return;
    res.json({
      ...view(ctx),
      questions: orderedQuestions(db, ctx.quiz).map(publicQuestion),
    });
  });

  app.post(root + "/preview", (req, res) => {
    const ctx = context(req, res, true);
    if (!ctx) return;
    const questions = db.questions.filter((q) => q.quiz === ctx.quiz._id);
    const answers = permittedAnswers(questions, req.body?.answers);
    if (!answers) {
      res.status(400).json({ message: "Invalid answer." });
      return;
    }
    const { questions: unused, ...feedback } = grade(questions, answers);
    res.json(feedback);
  });
}
