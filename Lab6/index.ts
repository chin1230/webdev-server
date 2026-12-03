import { Router, type Express } from "express";
import mongoose from "mongoose";
import * as dao from "./dao";

export default function Lab6(app: Express) {
  const router = Router();

  app.use("/lab6", router);

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/status", (_req, res) => {
    const connected = mongoose.connection.readyState === 1;
    const configured = Boolean(process.env.DATABASE_CONNECTION_STRING?.trim());

    res.json({
      mongo: connected,
      connected,
      database: connected ? mongoose.connection.name : null,
      note: configured
        ? "DATABASE_CONNECTION_STRING is configured"
        : "DATABASE_CONNECTION_STRING not set",
    });
  });

  router.get("/todos", async (req, res) => {
    const { completed } = req.query;

    if (
      completed !== undefined &&
      completed !== "true" &&
      completed !== "false"
    ) {
      res.status(400).json({
        message: "Use true or false for completed.",
      });
      return;
    }

    const filter = completed === undefined ? undefined : completed === "true";

    const todos = await dao.findTodos(filter);
    res.json(todos);
  });

  router.param("id", (_req, res, next, id: string) => {
    if (!mongoose.isObjectIdOrHexString(id)) {
      res.status(400).json({ message: "Invalid todo ID." });
      return;
    }

    next();
  });

  router.get("/todos/:id", async (req, res) => {
    const todo = await dao.findTodoById(req.params.id);

    if (!todo) {
      res.status(404).json({ message: "Todo not found." });
      return;
    }

    res.json(todo);
  });

  router.post("/todos", async (req, res) => {
    const title = req.body?.title;

    if (typeof title !== "string" || !title.trim()) {
      res.status(400).json({ message: "Enter a title." });
      return;
    }

    const todo = await dao.createTodo(title.trim());
    res.status(201).json(todo);
  });

  router.put("/todos/:id", async (req, res) => {
    const completed = req.body?.completed;

    if (typeof completed !== "boolean") {
      res.status(400).json({
        message: "Completed must be true or false.",
      });
      return;
    }

    const todo = await dao.setCompleted(req.params.id, completed);

    if (!todo) {
      res.status(404).json({ message: "Todo not found." });
      return;
    }

    res.json(todo);
  });

  router.delete("/todos/:id", async (req, res) => {
    const result = await dao.deleteTodo(req.params.id);

    if (!result.deletedCount) {
      res.status(404).json({ message: "Todo not found." });
      return;
    }

    res.sendStatus(204);
  });
}
