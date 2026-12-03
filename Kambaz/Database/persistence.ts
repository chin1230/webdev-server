import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import db, { defaultQuizSettings } from "./index";

const file = resolve(process.env.KAMBAZ_DB_PATH || "data/kambaz.sqlite");
mkdirSync(dirname(file), { recursive: true });
const sql = new DatabaseSync(file);
sql.exec("PRAGMA busy_timeout = 5000");
sql.exec(
  "CREATE TABLE IF NOT EXISTS kambaz (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)",
);
sql.prepare("INSERT OR IGNORE INTO kambaz VALUES (1, 1, ?)").run(JSON.stringify(db));
const readVersion = sql.prepare("SELECT version FROM kambaz WHERE id = 1");
const read = sql.prepare("SELECT version, data FROM kambaz WHERE id = 1");
const update = sql.prepare(
  "UPDATE kambaz SET version = version + 1, data = ? WHERE id = 1 AND version = ?",
);
let version = 0;

function restore() {
  const row = read.get() as { version: number; data: string };
  const saved = JSON.parse(row.data) as typeof db;
  Object.assign(db, saved, {
    quizzes: saved.quizzes.map((quiz) => ({ ...defaultQuizSettings, ...quiz })),
    drafts: saved.drafts ?? [],
  });
  version = row.version;
}

export function refreshDatabase() {
  if (readVersion.get().version !== version) restore();
}

export function saveDatabase() {
  try {
    if (update.run(JSON.stringify(db), version).changes !== 1) {
      throw new Error("The database changed. Please retry.");
    }
    version++;
  } catch (error) {
    restore();
    throw error;
  }
}

restore();
